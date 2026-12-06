"""Self-check: you can name your three coaches and pick their faces, only from the ready-made
portraits, and each coach chats about its own job.

    MONGO_URL=x DB_NAME=t python3 backend/test_team.py
"""
import asyncio

from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

import partner_chat as pchat
import server
import team

server.db = AsyncMongoMockClient()["test"]
server.is_content_flagged = lambda text: asyncio.sleep(0, result=text.lower() == "badword")
current = {"user": {"user_id": "u1", "training_partner": {"name": "Rocco", "personality": "Tough"}}}
server.app.dependency_overrides[server.get_current_user] = lambda: current["user"]
client = TestClient(server.app)


def run(coro):
    return asyncio.get_event_loop().run_until_complete(coro)


def test_named_characters_for_each_coach():
    p = client.get("/api/team/portraits").json()
    assert set(p) == {"fight", "sc", "promoter"}
    assert len(p["fight"]) == 10 and [f["name"] for f in p["fight"]][:3] == ["Tank", "Kingston", "Pops"]
    assert [f["name"] for f in p["sc"]][:3] == ["Viktor", "Titan", "Bear"]
    assert [f["name"] for f in p["promoter"]][:3] == ["Lucky", "Sterling", "Charlie"]
    for role, faces in p.items():
        assert len(faces) == (10 if role == "fight" else 8) and {f["gender"] for f in faces} == {"male", "female"}
        assert all(f["url"].startswith(server.FRONTEND_URL + "/team/") for f in faces), "faces ship inside the app"
        assert all(team.clean_name(f["name"]) == f["name"] for f in faces), "every suggested name can be saved"
        assert len({f["name"] for f in faces}) == len(faces)
    assert p["sc"][0]["url"] != p["fight"][0]["url"], "each coach has its own faces"
    assert client.get("/api/team/portraits").json() == p, "the same portraits for everyone, so they load fast"


def test_naming_the_team_saves_names_and_faces():
    run(server.db.users.insert_one({"user_id": "u1", "training_partner": {"name": "Rocco", "style": "x"}}))
    r = client.put("/api/team", json={"fight": {"name": "Mickey", "portrait": "c3"},
                                      "sc": {"name": "Dre", "portrait": "c7"},
                                      "promoter": {"name": "Don", "portrait": "c1"}})
    assert r.status_code == 200, r.text
    u = run(server.db.users.find_one({"user_id": "u1"}))
    assert u["training_partner"]["name"] == "Mickey" and u["training_partner"]["style"] == "x"
    assert u["training_partner"]["avatar_url"] == team.portrait_url("fight", "c3", server.FRONTEND_URL)
    assert u["training_partner"]["appearance_gender"] == "male"
    assert u["team"]["sc"] == {"name": "Dre", "avatar_url": team.portrait_url("sc", "c7", server.FRONTEND_URL)}
    assert r.json()["promoter"]["name"] == "Don"


def test_only_ready_made_portraits_and_clean_names():
    assert client.put("/api/team", json={"sc": {"name": "Dre", "portrait": "http://evil"}}).status_code in (400, 422)
    assert client.put("/api/team", json={"sc": {"name": "Dre", "portrait": "z9"}}).status_code == 400
    assert client.put("/api/team", json={"sc": {"name": "", "portrait": "c1"}}).status_code == 400
    assert client.put("/api/team", json={"sc": {"name": "x" * 21}}).status_code == 400
    assert client.put("/api/team", json={"sc": {"name": "<script>"}}).status_code == 400
    assert client.put("/api/team", json={"sc": {"name": "badword"}}).status_code == 400


def test_each_coach_chats_about_its_own_job():
    user = {"training_partner": {"name": "Mickey"}, "team": {"sc": {"name": "Dre"}}}
    sc = pchat.system_prompt(team.coach(user, "sc"), ["10 sessions"], role="sc")
    assert "You are Dre, the strength and conditioning coach" in sc and "never heavy lifting" in sc
    promo = pchat.system_prompt(team.coach(user, "promoter"), ["10 sessions"], role="promoter")
    assert "You are Promoter, the promoter" in promo and "Never promise money" in promo
    fight = pchat.system_prompt(team.coach(user, "fight"), ["10 sessions"])
    assert "You are Mickey, a boxing training partner" in fight


def test_the_chat_answers_as_the_coach_you_asked():
    server.GEMINI_API_KEY = ""
    current["user"] = {"user_id": "u1", "training_partner": {"name": "Mickey"}, "team": {"sc": {"name": "Dre"}}}
    r = client.post("/api/partner/ask", json={"messages": [{"role": "user", "text": "How do I get fitter?"}], "coach": "sc"})
    assert r.status_code == 200 and r.json()["name"] == "Dre"
    r = client.post("/api/partner/ask", json={"messages": [{"role": "user", "text": "Hi"}]})
    assert r.json()["name"] == "Mickey"
    assert client.post("/api/partner/ask", json={"messages": [{"role": "user", "text": "Hi"}], "coach": "boss"}).status_code == 422


def test_every_face_ships_inside_the_app():
    import os
    folder = os.path.join(os.path.dirname(__file__), "..", "frontend", "public", "team")
    for role, faces in team.portraits().items():
        for f in faces:
            path = os.path.join(folder, f"{role}-{f['id']}.jpg")
            assert os.path.getsize(path) > 3000, path


if __name__ == "__main__":
    tests = [v for k, v in dict(globals()).items() if k.startswith("test_") and callable(v)]
    for t in tests:
        t()
        print(f"ok  {t.__name__}")
    print(f"\n{len(tests)} passed")
