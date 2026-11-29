// las vistas se cargan solo cuando se necesitan
const identityVerification = () => import('./views/identity-verification.vue');
const staffSignIn = () => import('./views/staff-sign-in.vue');

// rutas de acceso, son públicas porque todavía no hay sesión
const iamRoutes = [
    { path: 'identity-verification', name: 'iam-identity-verification', component: identityVerification, meta: { title: 'Acceso conductor', public: true } },
    { path: 'staff-sign-in',         name: 'iam-staff-sign-in',         component: staffSignIn,           meta: { title: 'Acceso empresa',   public: true } }
];

export default iamRoutes;
