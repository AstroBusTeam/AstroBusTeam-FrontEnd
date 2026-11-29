import axios from "axios";
import {getAuthToken, notifyUnauthorized} from "./auth-token.js";

// url de la api, viene del archivo .env
const platformApi = import.meta.env.VITE_SAFEBUS_API_URL;

// Wraps one axios instance so every API class shares the same base URL and headers.
export class BaseApi {
    #http;

    constructor() {
        // creamos axios con la url base
        this.#http = axios.create({
            baseURL: platformApi,
            headers: {
                'Content-Type': 'application/json'
            },
        });

        // en cada petición se envía el token de la sesión (si existe)
        this.#http.interceptors.request.use((config) => {
            const token = getAuthToken();
            if (token) config.headers.Authorization = `Bearer ${token}`;
            return config;
        });

        // si el backend responde 401 teniendo un token, la sesión venció y se cierra
        this.#http.interceptors.response.use(
            (response) => response,
            (error) => {
                if (error.response?.status === 401 && getAuthToken()) notifyUnauthorized();
                return Promise.reject(error);
            }
        );
    }

    // Exposes the axios instance to the endpoint classes.
    get http() {
        return this.#http;
    }
}
