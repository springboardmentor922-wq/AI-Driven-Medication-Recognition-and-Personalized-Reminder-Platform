from app.services.medicine_info import search_medicine_info


def test_search_medicine_info_requires_name():
    result = search_medicine_info("")
    assert result["found"] is False
    assert "required" in result["error"].lower()


def test_search_medicine_info_returns_source_metadata(monkeypatch):
    class FakeResponse:
        def raise_for_status(self):
            return None

        def json(self):
            return {
                "results": [
                    {
                        "openfda": {
                            "brand_name": ["ExampleBrand"],
                            "generic_name": ["example ingredient"],
                            "manufacturer_name": ["Example Pharma"],
                        },
                        "indications_and_usage": ["Used for testing."],
                    }
                ]
            }

    monkeypatch.setattr("app.services.medicine_info.requests.get", lambda *a, **k: FakeResponse())
    result = search_medicine_info("example")
    assert result["found"] is True
    info = result["info"]
    assert info["brand_name"] == "ExampleBrand"
    assert info["source"]
    assert info["source_url"]
    assert info["retrieved_at"]
