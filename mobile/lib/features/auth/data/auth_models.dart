class UserProfile {
  final String id;
  final String? email;
  final String? displayName;
  final String? phone;
  final String role;
  final String preferredCurrency;

  const UserProfile({
    required this.id,
    this.email,
    this.displayName,
    this.phone,
    required this.role,
    required this.preferredCurrency,
  });

  factory UserProfile.fromJson(Map<String, dynamic> json) {
    return UserProfile(
      id: json['id'] as String,
      email: json['email'] as String?,
      displayName: json['displayName'] as String?,
      phone: json['phone'] as String?,
      role: (json['role'] as String?) ?? 'driver',
      preferredCurrency: (json['preferredCurrency'] as String?) ?? 'NGN',
    );
  }
}

class LinkedIdentity {
  final String provider;
  final String providerUserId;
  final String? email;

  const LinkedIdentity({
    required this.provider,
    required this.providerUserId,
    this.email,
  });

  factory LinkedIdentity.fromJson(Map<String, dynamic> json) {
    return LinkedIdentity(
      provider: json['provider'] as String,
      providerUserId: json['providerUserId'] as String,
      email: json['email'] as String?,
    );
  }
}

class AuthSession {
  final String? accessToken;
  final String? refreshToken;
  final UserProfile user;

  const AuthSession({
    this.accessToken,
    this.refreshToken,
    required this.user,
  });

  factory AuthSession.fromJson(Map<String, dynamic> json) {
    return AuthSession(
      accessToken: json['accessToken'] as String?,
      refreshToken: json['refreshToken'] as String?,
      user: UserProfile.fromJson(json['user'] as Map<String, dynamic>),
    );
  }
}

class AuthProvidersInfo {
  final bool emailEnabled;
  final bool googleEnabled;
  final bool kingsChatEnabled;
  final String kingsChatStatus;
  final String? kingsChatMessage;

  const AuthProvidersInfo({
    this.emailEnabled = true,
    this.googleEnabled = true,
    this.kingsChatEnabled = false,
    this.kingsChatStatus = 'coming_soon',
    this.kingsChatMessage = 'Login with KingsChat is coming soon.',
  });

  factory AuthProvidersInfo.fromJson(Map<String, dynamic> json) {
    final kc = (json['kingschat'] as Map<String, dynamic>?) ?? {};
    return AuthProvidersInfo(
      emailEnabled: (json['email']?['enabled'] as bool?) ?? true,
      googleEnabled: (json['google']?['enabled'] as bool?) ?? true,
      kingsChatEnabled: (kc['enabled'] as bool?) ?? false,
      kingsChatStatus: (kc['status'] as String?) ?? 'coming_soon',
      kingsChatMessage: kc['message'] as String?,
    );
  }
}
