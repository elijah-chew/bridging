<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { supabase, getProfile, type Profile } from './lib/supabase';
import AppNav from './components/AppNav.vue';

const profile = ref<Profile | null>(null);

onMounted(() => {
  supabase.auth.getSession().then(async ({ data: { session } }) => {
    if (session) profile.value = await getProfile();
  });
  supabase.auth.onAuthStateChange(async (_event, session) => {
    profile.value = session ? await getProfile() : null;
  });
});
</script>

<template>
  <div class="app-root">
    <AppNav :profile="profile" />
    <main class="main">
      <router-view />
    </main>
  </div>
</template>
