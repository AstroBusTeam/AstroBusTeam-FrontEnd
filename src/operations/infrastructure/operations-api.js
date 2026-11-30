import {BaseApi} from "../../shared/infrastructure/base-api.js";
import {AdaptedEndpoint} from "../../shared/infrastructure/backend-adapter.js";

// ruta del endpoint, viene del archivo .env
const shiftsEndpointPath = import.meta.env.VITE_SHIFTS_ENDPOINT_PATH;

// api de turnos
export class OperationsApi extends BaseApi {
    #shiftsEndpoint;

    constructor() {
        super();
        // el adaptador traduce los datos entre el front y el backend
        this.#shiftsEndpoint = new AdaptedEndpoint('shifts', this, shiftsEndpointPath);
    }

    // turnos (no se eliminan, solo se terminan)
    getShifts()            { return this.#shiftsEndpoint.getAll(); }
    createShift(resource)  { return this.#shiftsEndpoint.create(resource); }
    updateShift(resource)  { return this.#shiftsEndpoint.update(resource.id, resource); }
}
