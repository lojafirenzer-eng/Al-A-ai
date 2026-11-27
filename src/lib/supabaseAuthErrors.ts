/**
 * Maps Supabase Auth errors to Portuguese messages for end users.
 * Pure module (no imports) so it can be unit-tested.
 * Never reveals whether an e-mail is registered (account enumeration).
 */
export function translateAuthError(err: unknown): string {
  const raw = (err && typeof err === 'object' && 'message' in err ? String((err as { message: unknown }).message) : String(err || '')).toLowerCase();
  const code = err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';

  if (code === 'invalid_credentials' || raw.includes('invalid login credentials')) {
    return 'E-mail ou senha incorretos.';
  }
  if (code === 'email_not_confirmed' || raw.includes('email not confirmed')) {
    return 'Confirme seu e-mail antes de entrar. Procure a mensagem da Mansory na sua caixa de entrada (e no spam).';
  }
  if (code === 'weak_password' || raw.includes('password should be') || raw.includes('weak password')) {
    return 'Senha fraca. Use pelo menos 8 caracteres, com letras e números.';
  }
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || raw.includes('rate limit')) {
    return 'Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.';
  }
  if (code === 'same_password') return 'A nova senha precisa ser diferente da atual.';
  if (code === 'session_expired' || code === 'refresh_token_not_found' || raw.includes('jwt expired')) {
    return 'Sua sessão expirou. Entre novamente.';
  }
  if (code === 'user_banned') return 'Esta conta está suspensa. Fale com o suporte da Mansory.';
  if (raw.includes('failed to fetch') || raw.includes('network')) {
    return 'Sem conexão com o servidor. Verifique sua internet e tente novamente.';
  }
  // user_already_exists is intentionally folded into a generic message.
  return 'Não foi possível concluir agora. Tente novamente em instantes.';
}

const OBVIOUS_PASSWORDS = new Set([
  'admin123', 'admin1234', 'senha123', 'senha1234', 'password1', 'password123', 'abc12345', 'qwerty123',
  '12345678a', 'a12345678', 'mansory123', 'tiktok123',
]);

export function validatePassword(pw: string): string | null {
  if (OBVIOUS_PASSWORDS.has(pw.toLowerCase())) return 'Essa senha é muito óbvia. Escolha outra.';
  if (pw.length < 8) return 'A senha precisa ter pelo menos 8 caracteres.';
  if (!/[a-zA-Z]/.test(pw) || !/\d/.test(pw)) return 'Use letras e números na senha.';
  if (pw.length > 72) return 'A senha pode ter no máximo 72 caracteres.';
  return null;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) && email.length <= 160;
}
