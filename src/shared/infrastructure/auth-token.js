// guarda el token de la sesión en memoria para que lo use el cliente http
let authToken = null;
// función que se ejecuta cuando el backend rechaza el token (vencido o inválido)
let unauthorizedHandler = null;

// guarda o borra el token
export function setAuthToken(token) {
    authToken = token ?? null;
}

// devuelve el token actual (o null si no hay sesión)
export function getAuthToken() {
    return authToken;
}

// registra qué hacer cuando el backend responde 401 con un token enviado
export function setUnauthorizedHandler(handler) {
    unauthorizedHandler = handler;
}

// avisa que el token ya no sirve
export function notifyUnauthorized() {
    if (unauthorizedHandler) unauthorizedHandler();
}
