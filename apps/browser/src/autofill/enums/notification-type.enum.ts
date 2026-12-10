const NotificationType = {
  AddLogin: "add",
  ChangePassword: "change",
  UnlockVault: "unlock",
  AtRiskPassword: "at-risk-password",
  PasskeyAutoAllow: "passkey-auto-allow",
  PasskeyAutoAllowConfirm: "passkey-auto-allow-confirm",
} as const;

type NotificationTypes = (typeof NotificationType)[keyof typeof NotificationType];

export { NotificationType, NotificationTypes };
