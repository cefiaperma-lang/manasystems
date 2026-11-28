// Paramètres de connexion à votre base Supabase.
// Supabase > Project Settings > API : copiez « Project URL » et la clé « anon public ».
// La clé « anon » est faite pour être publique : la sécurité repose sur les règles de la base.
window.CONFIG = {
  SUPABASE_URL: 'https://VOTRE-PROJET.supabase.co',
  SUPABASE_ANON_KEY: 'VOTRE-CLE-ANON',
  PC_TEL: '' // numéro du PC sécurité, affiché en cas d'alerte hors réseau (ex. '04 78 00 00 00')
};
