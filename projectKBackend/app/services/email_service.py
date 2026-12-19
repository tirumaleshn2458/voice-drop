import asyncio
import smtplib
from email.message import EmailMessage

PURPOSE_SUBJECTS = {
    "register": "Your Voice Drop verification code",
    "password-reset": "Your Voice Drop password reset code",
    "email-change": "Confirm your new Voice Drop email",
}


class EmailDeliveryError(RuntimeError):
    pass


class EmailService:
    """Sends one-time codes over SMTP. Never logs the address or the code."""

    def __init__(self, settings, logger) -> None:
        self.settings = settings
        self.logger = logger

    @property
    def configured(self) -> bool:
        return bool((self.settings.smtp_host or "").strip() and (self.settings.smtp_from_email or "").strip())

    def _send_blocking(self, message: EmailMessage) -> None:
        host = self.settings.smtp_host.strip()
        port = int(self.settings.smtp_port)
        with smtplib.SMTP(host, port, timeout=10) as client:
            if self.settings.smtp_use_tls:
                client.starttls()
            if self.settings.smtp_username:
                client.login(self.settings.smtp_username, self.settings.smtp_password or "")
            client.send_message(message)

    async def send_code(self, *, to_email: str, purpose: str, otp: str, ttl_seconds: int) -> None:
        if not self.configured:
            raise EmailDeliveryError("Email delivery is not configured")

        minutes = max(1, ttl_seconds // 60)
        message = EmailMessage()
        message["Subject"] = PURPOSE_SUBJECTS.get(purpose, "Your Voice Drop code")
        message["From"] = self.settings.smtp_from_email.strip()
        message["To"] = to_email
        message.set_content(
            f"Your Voice Drop code is {otp}.\n\n"
            f"It expires in {minutes} minutes. If you did not ask for it, you can ignore this email."
        )
        try:
            await asyncio.to_thread(self._send_blocking, message)
        except (OSError, smtplib.SMTPException) as exc:
            self.logger.error(f"email.delivery_failed purpose={purpose} error={type(exc).__name__}")
            raise EmailDeliveryError("Email delivery failed") from exc
        self.logger.info(f"email.delivered purpose={purpose}")
