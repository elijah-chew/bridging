<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { supabase } from '../lib/supabase';

type Legacy = { id: string; email: string; source: string | null; created_at: string };

const rows = ref<Legacy[]>([]);
const error = ref('');
const supabaseAuthCount = ref<number | null>(null);
const legacyWewebCount = ref<number | null>(null);

onMounted(async () => {
  const [legacy, registered, weweb] = await Promise.all([
    supabase
      .from('legacy_users')
      .select('id, email, source, created_at')
      .order('created_at', { ascending: false })
      .limit(500),
    supabase.from('registered_users').select('user_id', { count: 'exact', head: true }),
    supabase.from('legacy_users').select('id', { count: 'exact', head: true }).eq('source', 'weweb'),
  ]);
  if (legacy.error) error.value = legacy.error.message;
  else rows.value = legacy.data || [];
  supabaseAuthCount.value = registered.count ?? 0;
  legacyWewebCount.value = weweb.count ?? 0;
});
</script>

<template>
  <h1>Admin</h1>
  <p style="color: var(--muted)">
    Supabase sign-ups: <strong>{{ supabaseAuthCount ?? '…' }}</strong>
    · WeWeb legacy emails: <strong>{{ legacyWewebCount ?? '…' }}</strong>
    (historical list; logins are Supabase only).
  </p>
  <p v-if="error" class="error">{{ error }}</p>
  <table v-else class="admin-table">
    <thead>
      <tr>
        <th>Email</th>
        <th>Source</th>
        <th>Recorded</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="r in rows" :key="r.id">
        <td>{{ r.email }}</td>
        <td>{{ r.source || '—' }}</td>
        <td>{{ new Date(r.created_at).toLocaleDateString() }}</td>
      </tr>
    </tbody>
  </table>
</template>
