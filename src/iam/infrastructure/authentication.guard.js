import useIamStore from "../application/iam.store.js";

// deja entrar a las páginas públicas o a quien ya inició sesión, según su rol
export function authenticationGuard(to) {
    const iamStore = useIamStore();
    if (to.meta['public']) return true;
    // sin sesión lo mandamos a la pantalla de acceso
    if (!iamStore.isSignedIn) return { name: 'iam-identity-verification' };

    const inAdministration = to.path.startsWith('/administration');
    // la empresa solo usa la administración y el registro de alertas
    if (iamStore.isStaff && !inAdministration && !to.path.startsWith('/alerts')) {
        return { name: 'fleet-control-center' };
    }
    // el conductor no entra a la administración ni al registro de alertas (es de la central)
    if (iamStore.isDriver && (inAdministration || to.path.startsWith('/alerts'))) return { name: 'operations-dashboard' };
    return true;
}
