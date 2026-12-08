# Common utility functions for AI module
def clean_text(text: str) -> str:
    import re
    return re.sub(r"\s+", " ", text).strip()
