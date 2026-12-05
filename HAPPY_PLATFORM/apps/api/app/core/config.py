import os
from functools import lru_cache
from pathlib import Path
from typing import Literal, Self

from cryptography.fernet import Fernet
from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url

PROJECT_ROOT = Path(__file__).resolve().parents[4]
API_ROOT = PROJECT_ROOT / "apps" / "api"


def environment_files() -> tuple[Path, ...]:
    selected = os.environ.get("HAPPY_ENV_FILE")
    if selected:
        path = PROJECT_ROOT / selected
        if not path.is_file():
            raise ValueError("HAPPY_ENV_FILE does not exist.")
        return (path,)
    return (PROJECT_ROOT / ".env", API_ROOT / ".env")


class Settings(BaseSettings):
    app_name: str = "HAPPY Management Platform"
    app_env: Literal["development", "test", "staging", "production"] = "development"
    log_level: str = "INFO"
    database_url: str = Field(
        default="postgresql+psycopg://happy:happy_dev_password@localhost:5432/happy", repr=False
    )
    db_connect_timeout_seconds: int = Field(default=3, ge=1, le=30)
    db_pool_size: int = Field(default=5, ge=1, le=50)
    db_max_overflow: int = Field(default=5, ge=0, le=50)
    db_pool_timeout_seconds: int = Field(default=3, ge=1, le=30)
    db_pool_recycle_seconds: int = Field(default=1800, ge=60, le=86400)
    api_cors_origins: list[str] = Field(default_factory=lambda: ["http://localhost:3000"])
    s3_endpoint_url: str = "http://localhost:9000"
    s3_bucket: str = "happy-local-private"
    s3_region: str = "us-east-1"
    s3_access_key_id: SecretStr = SecretStr("happy_local")
    s3_secret_access_key: SecretStr = SecretStr("happy_local_storage_password")
    backup_s3_bucket: str = ""
    backup_s3_prefix: str = "database/"
    backup_retention_days: int = Field(default=35, ge=7, le=3650)
    restore_admin_url: SecretStr = SecretStr("")
    alert_webhook_url: SecretStr = SecretStr("")
    otel_exporter_otlp_endpoint: str = ""
    otel_exporter_otlp_headers: dict[str, str] = Field(default_factory=dict, repr=False)
    auth_session_hours: int = Field(default=8, ge=1, le=168)
    auth_idle_minutes: int = Field(default=30, ge=1, le=1440)
    auth_login_limit: int = Field(default=5, ge=1, le=100)
    auth_ip_limit: int = Field(default=30, ge=1, le=1000)
    auth_account_limit: int = Field(default=50, ge=1, le=1000)
    auth_window_minutes: int = Field(default=15, ge=1, le=60)
    oidc_issuer: str = ""
    oidc_client_id: str = ""
    oidc_client_secret: SecretStr = SecretStr("")
    oidc_redirect_uri: str = ""
    oidc_post_login_uri: str = ""
    oidc_provider_name: str = "Organizational SSO"
    oidc_allowed_email_domains: list[str] = Field(default_factory=list)
    demand_vacancy_confirmation_required: bool = True
    # First calendar year of the HAPPY programme, for DQA periods (Y1Q1 ...). Derived
    # from the DQA workbook, where July 2026 is Y3Q3; confirm with the programme.
    programme_first_year: int = Field(default=2024, ge=2000, le=2100)
    # Filled in before a vacancy can be activated (decided 4 Dec 2026). Drafts,
    # including employer-intake drafts, may stay incomplete until then.
    demand_vacancy_required_fields: list[str] = Field(
        default_factory=lambda: [
            "description",
            "location_region_code",
            "location_district_code",
            "location_community",
            "salary_min",
            "salary_frequency",
            "work_days_text",
            "work_hours_text",
            "benefits",
            "demand_owner_id",
        ]
    )
    enable_legacy_integrations: bool = False
    public_intake_limit: int = Field(default=20, ge=1, le=1000)
    employer_intake_notice_text: str = ""
    supply_privacy_notice_text: str = ""
    supply_privacy_notice_version: str = ""
    supply_onboarding_policy_approved: bool = False
    # Required before onboarding can be completed, on top of the built-in
    # Ghana Card (decided 4 Dec 2026).
    supply_required_fields: list[str] = Field(
        default_factory=lambda: [
            "employment_status",
            "region_code",
            "district_code",
            "date_of_birth",
            "sex",
            "onboarding_date",
        ]
    )
    supply_required_sections: list[str] = Field(
        default_factory=lambda: ["basic", "contact", "consent"]
    )
    file_max_bytes: int = Field(default=10485760, ge=1024, le=26214400)
    file_scan_host: str = ""
    file_scan_port: int = Field(default=3310, ge=1, le=65535)
    cv_parser_provider: str = ""
    cv_parser_model: str = ""
    cv_parser_url: str = ""
    cv_parser_hostport: str = Field(default="", pattern=r"^(?:[A-Za-z0-9.-]+:[0-9]{1,5})?$")
    cv_parser_token: SecretStr = SecretStr("")
    cv_parser_timeout_seconds: int = Field(default=60, ge=5, le=300)
    cv_parser_max_attempts: int = Field(default=5, ge=1, le=20)
    background_job_max_attempts: int = Field(default=5, ge=1, le=20)
    background_job_lease_seconds: int = Field(default=300, ge=30, le=3600)
    background_worker_poll_seconds: float = Field(default=2, ge=0.1, le=60)
    hamis_integration_token: SecretStr = SecretStr("")
    employer_portal_integration_token: SecretStr = SecretStr("")
    identity_encryption_key: SecretStr = SecretStr("")
    identity_lookup_key: SecretStr = SecretStr("")

    @model_validator(mode="after")
    def legacy_release_boundary(self) -> Self:
        if self.enable_legacy_integrations and self.app_env in {"staging", "production"}:
            raise ValueError(
                "Legacy intake integrations cannot be enabled in a release environment."
            )
        return self

    @field_validator("identity_encryption_key")
    @classmethod
    def valid_encryption_key(cls, value: SecretStr) -> SecretStr:
        raw = value.get_secret_value()
        if raw:
            try:
                Fernet(raw.encode("ascii"))
            except (ValueError, TypeError):
                raise ValueError("IDENTITY_ENCRYPTION_KEY must be a valid Fernet key.") from None
        return value

    @field_validator("database_url", mode="before")
    @classmethod
    def postgres_driver(cls, value: str) -> str:
        # Render provides standard PostgreSQL URLs; this project uses psycopg 3.
        if value.startswith("postgres://"):
            return value.replace("postgres://", "postgresql+psycopg://", 1)
        if value.startswith("postgresql://"):
            return value.replace("postgresql://", "postgresql+psycopg://", 1)
        return value

    @model_validator(mode="after")
    def production_safety(self) -> Self:
        if self.app_env != "production":
            return self
        database = make_url(self.database_url)
        failures: list[str] = []
        if database.password in {None, "", "happy_dev_password"}:
            failures.append("DATABASE_URL must use a production credential")
        if self.s3_secret_access_key.get_secret_value() in {
            "",
            "happy_local_storage_password",
        }:
            failures.append("S3_SECRET_ACCESS_KEY must use a production credential")
        if not self.api_cors_origins or any(
            not origin.startswith("https://") for origin in self.api_cors_origins
        ):
            failures.append("API_CORS_ORIGINS must contain only HTTPS origins")
        if not self.identity_encryption_key.get_secret_value():
            failures.append("IDENTITY_ENCRYPTION_KEY is required")
        if len(self.identity_lookup_key.get_secret_value()) < 32:
            failures.append("IDENTITY_LOOKUP_KEY must contain at least 32 characters")
        if not self.backup_s3_bucket:
            failures.append("BACKUP_S3_BUCKET is required")
        if not self.alert_webhook_url.get_secret_value():
            failures.append("ALERT_WEBHOOK_URL is required")
        if not self.otel_exporter_otlp_endpoint.startswith("https://"):
            failures.append("OTEL_EXPORTER_OTLP_ENDPOINT must use HTTPS")
        hamis_token = self.hamis_integration_token.get_secret_value()
        if hamis_token and len(hamis_token) < 32:
            failures.append("HAMIS_INTEGRATION_TOKEN must contain at least 32 characters")
        employer_token = self.employer_portal_integration_token.get_secret_value()
        if employer_token and len(employer_token) < 32:
            failures.append("EMPLOYER_PORTAL_INTEGRATION_TOKEN must contain at least 32 characters")
        oidc_values = [
            self.oidc_issuer,
            self.oidc_client_id,
            self.oidc_client_secret.get_secret_value(),
            self.oidc_redirect_uri,
            self.oidc_post_login_uri,
        ]
        if any(oidc_values) and not all(oidc_values):
            failures.append("OIDC configuration must be complete when SSO is enabled")
        if self.oidc_redirect_uri and not self.oidc_redirect_uri.startswith("https://"):
            failures.append("OIDC_REDIRECT_URI must use HTTPS")
        if self.oidc_post_login_uri and not self.oidc_post_login_uri.startswith("https://"):
            failures.append("OIDC_POST_LOGIN_URI must use HTTPS")
        if failures:
            raise ValueError("Unsafe production configuration: " + "; ".join(failures))
        return self

    model_config = SettingsConfigDict(
        env_file=environment_files(),
        env_file_encoding="utf-8",
        extra="ignore",
        hide_input_in_errors=True,
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
