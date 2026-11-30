import {computed, reactive, ref} from "vue";
import {IamApi} from "../infrastructure/iam-api.js";
import {setAuthToken} from "../../shared/infrastructure/auth-token.js";
import {resetCatalog} from "../../shared/infrastructure/backend-adapter.js";
import {Driver} from "../../fleet/domain/model/driver.entity.js";
import {Vehicle} from "../../fleet/domain/model/vehicle.entity.js";

const iamApi = new IamApi();
// nombre con el que se guarda la sesión en el navegador
const SESSION_KEY = 'safebus-session';
// roles de la empresa que usan la administración
const STAFF_ROLES = ['admin', 'operator'];

// lee la sesión guardada para no perderla al recargar (si el token venció no se restaura)
function readSavedSession() {
    try {
        const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY));
        if (!saved || !saved.token) return null;
        if (saved.expiresAt && new Date(saved.expiresAt) <= new Date()) {
            sessionStorage.removeItem(SESSION_KEY);
            return null;
        }
        return {
            token: saved.token,
            role: saved.role ?? null,
            username: saved.username ?? null,
            // Reconstructs domain entities from serialized session data to restore their class behavior.
            driver: saved.driver ? new Driver(saved.driver) : null,
            vehicle: saved.vehicle ? new Vehicle(saved.vehicle) : null
        };
    } catch {
        return null;
    }
}

function createIamStore() {
    // si había una sesión guardada empezamos con ella y el cliente http ya envía su token
    const savedSession = readSavedSession();
    if (savedSession) setAuthToken(savedSession.token);

    const currentDriver = ref(savedSession?.driver ?? null);
    const currentVehicle = ref(savedSession?.vehicle ?? null);
    const token = ref(savedSession?.token ?? null);
    const role = ref(savedSession?.role ?? null);
    const username = ref(savedSession?.username ?? null);

    // hay sesión mientras exista un token
    const isSignedIn = computed(() => token.value !== null);
    // la empresa (administrador u operador) usa la administración
    const isStaff = computed(() => STAFF_ROLES.includes(role.value));
    // el conductor usa el panel de operación
    const isDriver = computed(() => currentDriver.value !== null);

    // verifica el código del empleado en el backend (que también entrega el token)
    async function verifyEmployeeCode(employeeCode) {
        try {
            const response = await iamApi.verifyDriver(employeeCode.trim().toUpperCase());
            const identity = response.data;
            // el token se usa ya para pedir los datos completos del conductor y de su bus
            setAuthToken(identity.token);
            // Retrieves driver and vehicle details concurrently to reduce identity verification latency.
            const [driverResponse, vehicleResponse] = await Promise.all([
                iamApi.getDriverById(identity.driverId),
                iamApi.getVehicleById(identity.vehicleId)
            ]);
            return {
                driver: new Driver(driverResponse.data),
                vehicle: new Vehicle(vehicleResponse.data),
                token: identity.token,
                expiresAt: identity.expiresAt
            };
        } catch (error) {
            // si falla se vuelve al token de la sesión actual (o a ninguno)
            setAuthToken(token.value);
            const status = error.response?.status;
            // el código no existe o no tiene el formato correcto
            if (status === 404 || status === 400) return { error: 'invalid-code' };
            if (status === 403) {
                // el conductor está inactivo o no tiene un bus asignado
                const reason = error.response.data?.code;
                return { error: reason === 'driver-not-active' ? 'unauthorized' : 'no-vehicle' };
            }
            // cualquier otro fallo de la api se muestra como error de conexión
            console.error(error);
            return { error: 'connection' };
        }
    }

    // guarda el conductor, su bus y su token (también en el navegador)
    function signIn(driver, vehicle, session) {
        currentDriver.value = driver;
        currentVehicle.value = vehicle;
        token.value = session.token;
        role.value = 'driver';
        username.value = driver.employeeCode;
        setAuthToken(session.token);
        resetCatalog();
        sessionStorage.setItem(SESSION_KEY, JSON.stringify({
            driver, vehicle, token: session.token, expiresAt: session.expiresAt, role: 'driver', username: driver.employeeCode
        }));
    }

    // inicia sesión de la empresa con usuario y contraseña
    async function signInStaff(usernameInput, password) {
        try {
            const response = await iamApi.signIn(usernameInput.trim(), password);
            const user = response.data;
            // los usuarios con rol conductor entran por el acceso del conductor
            if (!STAFF_ROLES.includes(user.role)) return { error: 'not-staff' };
            currentDriver.value = null;
            // Prevents vehicle data from a previous driver session from remaining in the staff session.
            currentVehicle.value = null;
            token.value = user.token;
            role.value = user.role;
            username.value = user.username;
            setAuthToken(user.token);
            resetCatalog();
            sessionStorage.setItem(SESSION_KEY, JSON.stringify({
                token: user.token, expiresAt: user.expiresAt, role: user.role, username: user.username
            }));
            return { user };
        } catch (error) {
            const status = error.response?.status;
            // Distinguishes invalid credentials from inactive accounts using the API response status.
            if (status === 400 || status === 401) return { error: 'invalid-credentials' };
            if (status === 403) return { error: 'inactive' };
            console.error(error);
            return { error: 'connection' };
        }
    }

    // borra la sesión
    function signOut() {
        currentDriver.value = null;
        currentVehicle.value = null;
        token.value = null;
        role.value = null;
        username.value = null;
        setAuthToken(null);
        resetCatalog();
        sessionStorage.removeItem(SESSION_KEY);
    }

    return reactive({
        currentDriver, currentVehicle, role, username, isSignedIn, isStaff, isDriver,
        verifyEmployeeCode, signIn, signInStaff, signOut
    });
}

// el store se crea una sola vez y todos los componentes lo comparten
let iamStore = null;

const useIamStore = () => {
    if (iamStore === null) iamStore = createIamStore();
    return iamStore;
};

export default useIamStore;
