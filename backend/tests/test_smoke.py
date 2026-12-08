def test_project_package_imports():
    # Basic packaging smoke test; integration tests should use a dedicated test database.
    import app.main
    assert app.main.app.title == "BookIt API"
