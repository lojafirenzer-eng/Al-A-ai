/** Portuguese messages for Firebase e-mail/password auth. Pure (unit-tested). */
export function translateFirebaseAuthError(err: unknown): string {
  const code = err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
      return 'E-mail ou senha incorretos.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas. Aguarde alguns minutos ou redefina a senha.';
    case 'auth/operation-not-allowed':
      return 'O login por senha ainda não foi ativado no Firebase (Authentication → Sign-in method → E-mail/senha).';
    case 'auth/weak-password':
      return 'Senha fraca. Use pelo menos 10 caracteres, com letras e números.';
    case 'auth/requires-recent-login':
      return 'Por segurança, entre de novo com o Google e tente outra vez.';
    case 'auth/provider-already-linked':
    case 'auth/credential-already-in-use':
    case 'auth/email-already-in-use':
      return 'Este e-mail já tem conta. Use "Esqueci minha senha" para criar ou trocar a senha.';
    case 'auth/network-request-failed':
      return 'Sem conexão. Verifique a internet e tente de novo.';
    default:
      return 'Não foi possível concluir agora. Tente novamente.';
  }
}

export function validateAdminPassword(pw: string): string | null {
  if (pw.length < 10) return 'A senha precisa ter pelo menos 10 caracteres.';
  if (!/[a-zA-Z]/.test(pw) || !/\d/.test(pw)) return 'Use letras e números na senha.';
  if (/^(admin|senha|password|mansory)/i.test(pw) || /123456|qwerty/i.test(pw)) return 'Essa senha é fácil de adivinhar. Escolha outra.';
  return null;
}
