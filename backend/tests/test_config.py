from app.core.config import Settings


def test_cors_origins_are_split_by_comma() -> None:
    settings = Settings(cors_origins="http://a.com, https://b.com ,", _env_file=None)
    assert settings.cors_origin_list == ["http://a.com", "https://b.com"]
