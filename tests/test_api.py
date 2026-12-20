from fastapi.testclient import TestClient


def test_api(tmp_path, monkeypatch):
    monkeypatch.setenv("FEST_DB", "sqlite:///" + str(tmp_path / "test.db"))
    from app.main import app, token

    with TestClient(app) as c:
        c.headers.update({"Authorization": "Bearer " + token})
        assert c.get("/").status_code == 200
        run = c.post("/api/runs").json()
        key = "/api/runs/" + run["id"]
        assert c.get(key).json() == run
        for i, u in enumerate(run["updates"]):
            payload = {"version": i, "update": u}
            preview = c.post(key + "/update?preview=true", json=payload).json()
            assert len(c.get(key).json()["versions"]) == i + 1
            saved = c.post(key + "/update", json=payload).json()
            assert saved["versions"][-1] == preview
            assert c.post(key + "/update", json=payload).status_code == 409
        assert (
            c.post(
                key + "/update",
                json={
                    "version": 4,
                    "update": {"kind": "budget", "at": 6, "amount": 10},
                },
            ).status_code
            == 422
        )
        assert len(c.get(key).json()["versions"]) == 5
        assert (
            c.post("/api/runs", json=run["festival"]).json()["versions"][0]
            == run["versions"][0]
        )
        assert len(c.get("/api/runs").json()) == 3
        assert c.post("/api/runs", json={"invalid": True}).status_code == 422


def test_privacy_and_publication(tmp_path, monkeypatch):
    from app.main import app, token

    with TestClient(app) as c:
        key = c.get("/api/student").json()["id"]
        for url in ["/api/runs", "/api/desk", "/api/runs/" + key]:
            assert c.get(url).status_code == 401
        for path in [
            "",
            "/" + key + "/update",
            "/" + key + "/publish",
            "/" + key + "/ask",
        ]:
            assert c.post("/api/runs" + path, json={}).status_code == 401
        a = {"Authorization": "Bearer " + token}
        r = c.post("/api/runs", headers=a).json()
        assert key != r["id"]
        assert c.get("/api/student").json()["id"] == key
        url = "/api/runs/" + r["id"]
        c.post(
            url + "/publish",
            headers=a,
            json={"message": "Schedule online", "version": 0},
        ).raise_for_status()
        c.post(
            url + "/update", headers=a, json={"version": 0, "update": r["updates"][0]}
        ).raise_for_status()
        data = c.get("/api/student")
        assert (
            data.json()["message"] == "Schedule online"
            and data.json()["versions"][0]["version"] == 1
        )
        assert all(
            x not in data.text
            for x in [
                '"cost"',
                '"team"',
                '"budget"',
                '"volunteers"',
                '"staff"',
                '"speaker"',
            ]
        )


def test_model_proposal_is_read_only(monkeypatch):
    from app.main import app, token
    import openai
    from types import SimpleNamespace

    monkeypatch.setenv("OPENAI_API_KEY", "fake")
    monkeypatch.setenv("FEST_AI", "1")

    class Fake:
        def __init__(self, **kw):
            self.chat = SimpleNamespace(completions=self)

        def create(self, **kw):
            return SimpleNamespace(
                choices=[
                    SimpleNamespace(
                        message=SimpleNamespace(
                            content='{"answer":"Preview only","update":{"kind":"budget","amount":350000,"at":0}}'
                        )
                    )
                ]
            )

    monkeypatch.setattr(openai, "OpenAI", Fake)
    with TestClient(app) as c:
        public = c.get("/api/student").json()
        v = public["versions"][0]["version"]
        body = {"messages": [{"role": "user", "content": "Set budget"}], "version": v}
        assert c.post("/api/student/ask", json=body).json()["update"] is None
        a = {"Authorization": "Bearer " + token}
        assert (
            c.post("/api/runs/" + public["id"] + "/ask", headers=a, json=body).json()[
                "update"
            ]["amount"]
            == 350000
        )
        assert c.get("/api/student").json() == public
