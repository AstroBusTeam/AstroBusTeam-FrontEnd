<script setup>
import {ref} from "vue";
import {useI18n} from "vue-i18n";
import {useRouter} from "vue-router";
import useIamStore from "../../application/iam.store.js";
import LanguageSwitcher from "../../../shared/presentation/components/language-switcher.vue";

const { t } = useI18n();
const router = useRouter();
const iamStore = useIamStore();

// estado del formulario
const username = ref('');
const password = ref('');
// muestra el botón cargando mientras se espera al backend
const signingIn = ref(false);
// código del error, null si no hay error
const errorCode = ref(null);

// mensajes de error que se muestran (claves de traducción)
const errorMessages = {
  'invalid-credentials': { title: 'iam.errors.credentials-title', detail: 'iam.errors.credentials-detail' },
  'inactive':            { title: 'iam.errors.inactive-title',    detail: 'iam.errors.inactive-detail' },
  'not-staff':           { title: 'iam.errors.not-staff-title',   detail: 'iam.errors.not-staff-detail' },
  'connection':          { title: 'iam.errors.connection-title',  detail: 'iam.errors.connection-detail' }
};

// inicia sesión con usuario y contraseña y pasa a la administración
const signIn = async () => {
  signingIn.value = true;
  // se borra el error del intento anterior
  errorCode.value = null;
  const result = await iamStore.signInStaff(username.value, password.value);
  signingIn.value = false;
  // el store devuelve { error } o { user }
  if (result.error) {
    errorCode.value = result.error;
    return;
  }
  // el personal empieza en la central de control
  router.push({ name: 'fleet-control-center' });
};
</script>

<template>
  <div class="access-page">
    <!-- encabezado con el logo y el cambio de idioma -->
    <header class="flex justify-content-between align-items-center px-4 py-3">
      <div class="font-bold sb-accent">SECURITYBUS | URBANGUARD</div>
      <language-switcher/>
    </header>

    <div class="access-grid">
      <!-- lado izquierdo -->
      <section class="access-hero">
        <span class="sb-badge mb-3">{{ t('iam.staff.badge') }}</span>
        <h1 class="access-hero-title">{{ t('iam.staff.hero-title') }}</h1>
        <p class="sb-muted m-0">{{ t('iam.staff.hero-subtitle') }}</p>
      </section>

      <!-- formulario -->
      <section class="p-5">
        <div class="text-xl font-bold sb-accent">SecurityBus</div>
        <h2 class="text-2xl font-medium mt-1 mb-0">{{ t('iam.staff.title') }}</h2>
        <p class="sb-subtitle mb-4">{{ t('iam.staff.subtitle') }}</p>

        <!-- usuario y contraseña -->
        <!-- .prevent evita que el formulario recargue la página -->
        <form class="flex flex-column gap-2" @submit.prevent="signIn">
          <label class="sb-label" for="staff-username">{{ t('iam.staff.username') }}</label>
          <pv-input-text id="staff-username" v-model="username" autocomplete="username"
                         :placeholder="t('iam.staff.username-placeholder')" required/>
          <label class="sb-label mt-2" for="staff-password">{{ t('iam.staff.password') }}</label>
          <pv-input-text id="staff-password" v-model="password" type="password" autocomplete="current-password"
                         :placeholder="t('iam.staff.password-placeholder')" required/>
          <!-- :loading desactiva el botón mientras se inicia sesión -->
          <pv-button type="submit" class="mt-2" :label="t('iam.staff.submit')" icon="pi pi-sign-in" :loading="signingIn"/>
        </form>

        <!-- error del inicio de sesión -->
        <!-- el título y el detalle salen de errorMessages según el código -->
        <div v-if="errorCode" class="access-error mt-3">
          <i class="pi pi-times-circle mr-2"/>
          <strong>{{ t(errorMessages[errorCode].title) }}</strong>
          <div class="text-sm">{{ t(errorMessages[errorCode].detail) }}</div>
        </div>

        <!-- vuelve al acceso del conductor -->
        <div class="mt-4">
          <router-link :to="{ name: 'iam-identity-verification' }" class="sb-accent text-sm">
            {{ t('iam.staff.driver-link') }}
          </router-link>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.access-page {
  min-height: 100vh;
  background: var(--sb-bg);
}

/* dos columnas iguales: imagen y formulario */
.access-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  max-width: 1100px;
  margin: 0 auto;
  border: 1px solid var(--sb-border);
}

/* imagen de fondo hecha solo con degradados */
.access-hero {
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: flex-start;
  min-height: 520px;
  padding: 2.5rem;
  background:
      linear-gradient(to top, rgba(0, 0, 0, 0.9), rgba(0, 0, 0, 0.2)),
      repeating-linear-gradient(90deg, #2a2a2a 0 40px, #1d1d1d 40px 80px);
}

.access-hero-title {
  margin: 0 0 0.75rem;
  font-size: 2.5rem;
  line-height: 1.1;
}

/* caja roja del mensaje de error */
.access-error {
  padding: 0.75rem;
  color: #ff8a80;
  background: var(--sb-danger-dark);
  border: 1px solid var(--sb-danger);
}

/* en pantallas chicas el formulario va debajo de la imagen */
@media (max-width: 800px) {
  .access-grid {
    grid-template-columns: 1fr;
  }

  .access-hero {
    min-height: 260px;
  }
}
</style>
