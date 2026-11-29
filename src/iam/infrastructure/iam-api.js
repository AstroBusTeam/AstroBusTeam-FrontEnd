import {BaseApi} from "../../shared/infrastructure/base-api.js";
import {AdaptedEndpoint} from "../../shared/infrastructure/backend-adapter.js";

// rutas de los endpoints, vienen del archivo .env
const driversEndpointPath       = import.meta.env.VITE_DRIVERS_ENDPOINT_PATH;
const vehiclesEndpointPath      = import.meta.env.VITE_VEHICLES_ENDPOINT_PATH;
const tokensEndpointPath        = import.meta.env.VITE_TOKENS_ENDPOINT_PATH ?? '/tokens';
const verificationEndpointPath  = import.meta.env.VITE_DRIVER_VERIFICATION_ENDPOINT_PATH ?? '/authentication/driver-verification';

// api para verificar al conductor, iniciar sesión de la empresa y traer los datos de la sesión
export class IamApi extends BaseApi {
    #driversEndpoint;
    #vehiclesEndpoint;

    constructor() {
        super();
        // los endpoints pasan por el adaptador para traducir los datos del backend
        this.#driversEndpoint  = new AdaptedEndpoint('drivers', this, driversEndpointPath);
        this.#vehiclesEndpoint = new AdaptedEndpoint('vehicles', this, vehiclesEndpointPath);
    }

    // verifica el código del conductor: el backend revisa que esté activo y con bus asignado, y devuelve un token
    verifyDriver(employeeCode) {
        return this.http.post(verificationEndpointPath, { employeeCode });
    }

    // inicia sesión con usuario y contraseña (administrador u operador) y devuelve un token
    signIn(username, password) {
        return this.http.post(tokensEndpointPath, { username, password });
    }

    // trae el conductor
    getDriverById(id) {
        return this.#driversEndpoint.getById(id);
    }

    // trae el bus
    getVehicleById(id) {
        return this.#vehiclesEndpoint.getById(id);
    }
}
