"""spaCy rule-based extraction of prescription fields (no model download needed)."""
import spacy
nlp = spacy.blank("en")
ruler = nlp.add_pipe("entity_ruler")
ruler.add_patterns(
    [{"label": "FORM", "pattern": [{"LOWER": {"IN": ["tab", "tab.", "tablet", "cap", "cap.", "capsule", "syp", "syrup", "inj", "inj.", "drops"]}}]},
     {"label": "STRENGTH", "pattern": [{"LIKE_NUM": True}, {"LOWER": {"IN": ["mg", "mcg", "g", "ml", "iu"]}}]},
     {"label": "STRENGTH", "pattern": [{"TEXT": {"REGEX": r"(?i)^\d+(\.\d+)?(mg|mcg|g|ml|iu)$"}}]},
     {"label": "FREQUENCY", "pattern": [{"LOWER": {"IN": ["od", "bd", "bid", "tid", "tds", "qid", "hs", "sos", "prn", "daily"]}}]}])

def medicines(text):
    """One candidate per line that starts with a dosage form. The user must confirm each."""
    found = []
    for line in text.splitlines():
        doc = nlp(line.strip())
        ents = {e.label_: e for e in reversed(doc.ents)}
        if "FORM" not in ents: continue
        start = ents["FORM"].end
        end = min([e.start for e in doc.ents if e.start >= start] + [len(doc)])
        name = doc[start:end].text.strip(" .-:")
        if name:
            found.append({"name": name, "form": ents["FORM"].text, "strength": ents["STRENGTH"].text if "STRENGTH" in ents else "",
                          "frequency": ents["FREQUENCY"].text if "FREQUENCY" in ents else ""})
    return found
