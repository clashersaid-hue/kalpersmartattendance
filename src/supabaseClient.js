// src/supabaseClient.js
import { createClient } from '@supabase/supabase-js';

// Ganti dengan URL dan ANON KEY dari Dashboard Supabase Anda
// (Settings -> API)
const supabaseUrl = 'https://rwurvqqzzlquzoynkzji.supabase.co';
const supabaseKey =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJ3dXJ2cXF6emxxdXpveW5remppIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzAwMjA4MjAsImV4cCI6MjA4NTU5NjgyMH0.ymXBE-OueNwZ_E4m4YiUtRMxgcmlmKJD7felfVR3jfE';

export const supabase = createClient(supabaseUrl, supabaseKey);
