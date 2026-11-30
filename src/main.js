import { createApp } from 'vue'
import './style.css'
import App from './App.vue'
import i18n from "./i18n.js";
// PrimeVue y nuestro tema
import PrimeVue from 'primevue/config';
import SafeBusTheme from "./safebus-theme.js";
import 'primeflex/primeflex.css';
import 'primeicons/primeicons.css';
import Tooltip from 'primevue/tooltip';
import {
    Avatar,
    Button,
    Checkbox,
    Column,
    ConfirmationService,
    ConfirmDialog,
    DataTable,
    Dialog,
    InputNumber,
    InputText,
    Select,
    SelectButton,
    Tag,
    Toast,
    ToastService,
    ToggleSwitch,
    Toolbar
} from "primevue";
// rutas de la app
import router from "./router.js";
// cuando el token vence se cierra la sesión y se vuelve al acceso
import {setUnauthorizedHandler} from "./shared/infrastructure/auth-token.js";
import useIamStore from "./iam/application/iam.store.js";

// la licencia de PrimeVue está en el archivo .env
const primeUiLicenseKey = import.meta.env.VITE_PRIME_UI_LICENSE_KEY;

// Centralizes unauthorized response handling to keep authentication state and navigation synchronized.
setUnauthorizedHandler(() => {
    useIamStore().signOut();
    router.push({ name: 'iam-identity-verification' });
});

// creamos la app y le agregamos idiomas, PrimeVue y el router
createApp(App)
    .use(i18n)
    // Dark mode is controlled explicitly through the app-dark CSS class instead of system preferences.
    .use(PrimeVue, {theme: { preset: SafeBusTheme, options: { darkModeSelector: '.app-dark' }}, ripple: true, license: primeUiLicenseKey})
    // Provides the service behind the confirmation dialogs (pv-confirm-dialog).
    .use(ConfirmationService)
    // Provides the service behind the toast notifications (pv-toast).
    .use(ToastService)
    // registramos los componentes de PrimeVue con el prefijo pv-
    .component('pv-avatar',         Avatar)
    .component('pv-button',         Button)
    .component('pv-checkbox',       Checkbox)
    .component('pv-column',         Column)
    .component('pv-confirm-dialog', ConfirmDialog)
    .component('pv-data-table',     DataTable)
    .component('pv-dialog',         Dialog)
    .component('pv-input-number',   InputNumber)
    .component('pv-input-text',     InputText)
    .component('pv-select',         Select)
    .component('pv-select-button',  SelectButton)
    .component('pv-tag',            Tag)
    .component('pv-toast',          Toast)
    .component('pv-toggle-switch',  ToggleSwitch)
    .component('pv-toolbar',        Toolbar)
    // Registers tooltips globally so components can use v-tooltip without local registration.
    .directive('tooltip',           Tooltip)
    // Installs the router: routes and navigation guard are defined in router.js.
    .use(router)
    // Mounts the application in the #app element of index.html.
    .mount('#app')
