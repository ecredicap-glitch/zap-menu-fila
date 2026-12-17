type SupabaseErrorLike = {
  code?: string;
  message?: string;
  status?: number;
};

function readError(error: unknown): SupabaseErrorLike {
  if (error && typeof error === "object") return error as SupabaseErrorLike;
  return typeof error === "string" ? { message: error } : {};
}

export function authErrorMessage(error: unknown): string {
  const { code, message = "", status } = readError(error);
  const normalized = `${code ?? ""} ${message}`.toLowerCase();

  if (
    normalized.includes("invalid_login_credentials") ||
    normalized.includes("invalid login credentials")
  ) {
    return "E-mail ou senha incorretos. Confira os dados e tente novamente.";
  }
  if (normalized.includes("email_not_confirmed") || normalized.includes("email not confirmed")) {
    return "Confirme seu e-mail pelo link enviado antes de entrar.";
  }
  if (
    normalized.includes("user_already_exists") ||
    normalized.includes("user already registered")
  ) {
    return "Este e-mail já tem uma conta. Entre ou solicite a recuperação da senha.";
  }
  if (normalized.includes("weak_password") || normalized.includes("password should be at least")) {
    return "Escolha uma senha mais forte e confira o tamanho mínimo exigido.";
  }
  if (
    normalized.includes("otp_expired") ||
    normalized.includes("flow_state_expired") ||
    normalized.includes("expired")
  ) {
    return "Este link de recuperação expirou. Solicite um novo link para redefinir sua senha.";
  }
  if (
    status === 429 ||
    code === "429" ||
    normalized.includes("rate_limit") ||
    normalized.includes("too many requests")
  ) {
    return "Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.";
  }
  if (
    normalized.includes("fetch") ||
    normalized.includes("network") ||
    normalized.includes("timeout")
  ) {
    return "Não foi possível conectar ao serviço de autenticação. Verifique sua conexão e tente novamente.";
  }
  return "Não foi possível concluir a autenticação. Tente novamente.";
}

export function onboardingErrorMessage(error: unknown): string {
  const { code, message = "" } = readError(error);
  const normalized = `${code ?? ""} ${message}`.toLowerCase();

  if (
    normalized.includes("pgrst202") ||
    normalized.includes("could not find the function") ||
    normalized.includes("function public.create_establishment_with_menu")
  ) {
    return "O banco ainda não está preparado para o onboarding. A equipe precisa aplicar as migrations pendentes antes do cadastro da loja.";
  }
  if (
    normalized.includes("42501") ||
    normalized.includes("authentication required") ||
    normalized.includes("not authenticated") ||
    normalized.includes("session expired")
  ) {
    return "Sua sessão expirou ou não tem permissão para criar a loja. Entre novamente e tente de novo.";
  }
  if (
    normalized.includes("22023") ||
    normalized.includes("invalid category") ||
    normalized.includes("invalid first menu item") ||
    normalized.includes("invalid establishment")
  ) {
    return "Confira o nome da loja, a categoria e os dados do primeiro produto.";
  }
  if (
    normalized.includes("fetch") ||
    normalized.includes("network") ||
    normalized.includes("timeout")
  ) {
    return "Não foi possível conectar ao banco. Verifique sua conexão e tente novamente.";
  }
  return "Não foi possível configurar a loja. Confira os dados e tente novamente.";
}
