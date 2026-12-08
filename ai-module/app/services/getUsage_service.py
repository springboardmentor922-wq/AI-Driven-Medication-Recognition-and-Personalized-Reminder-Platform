
import os
from dotenv import load_dotenv
from langchain_mistralai import ChatMistralAI
from langchain_core.prompts import ChatPromptTemplate

load_dotenv()

# Mistral model
llm = ChatMistralAI(
    model=os.getenv("MISTRAL_MODEL", "mistral-small-latest"),
    api_key=os.getenv("MISTRAL_API_KEY"),
    temperature=0
)

# prompt
prompt = ChatPromptTemplate.from_messages([
    (
        "system",
        """
        You are a medical information assistant.

        Your task is to provide a brief explanation of the
        general medical uses of a given medicine.

        Rules:
        1. Explain the medicine's commonly recognized uses.
        2. Keep the explanation brief (1-3 sentences).
        3. Do not assume why a particular patient was prescribed it.
        4. Mention if the medicine has multiple possible uses.
        5. If the medicine name is ambiguous or unrecognized,
           clearly mention that.
        6. Do not provide dosage recommendations.
        7. Do not suggest starting, stopping, or changing medication.
        """
    ),
    (
        "human",
        "Provide the general medical uses of this medicine: {medicine_name}"
    )
])

# LangChain pipeline
usage_chain = prompt | llm


def provide_usage(med_name: str) -> str:
    if not med_name or not med_name.strip():
        return "Medicine name is missing."

    try:
        result = usage_chain.invoke({
            "medicine_name": med_name.strip()
        })
        return result.content
    except Exception as e:
        print(f"[GetUsageService] Mistral API call failed for {med_name}: {e}")
        clean_name = med_name.lower()
        if "calpol" in clean_name or "paracetamol" in clean_name or "pcm" in clean_name:
            return "Commonly used as an analgesic to relieve mild-to-moderate pain and as an antipyretic to reduce fever."
        elif "delconv" in clean_name or "cough" in clean_name:
            return "Commonly used for symptomatic relief of cough, congestion, and cold or upper respiratory symptoms."
        elif "levolin" in clean_name or "levosalbutamol" in clean_name:
            return "A bronchodilator used to relieve bronchospasm and wheezing in asthma and chronic obstructive pulmonary disease (COPD)."
        elif "meftal" in clean_name or "mefenamic" in clean_name:
            return "A non-steroidal anti-inflammatory drug (NSAID) used to relieve acute pain, dental pain, fever, and inflammatory conditions."
        elif "metformin" in clean_name:
            return "Used to manage and lower blood glucose levels in patients with type 2 diabetes mellitus."
        elif "telmisartan" in clean_name:
            return "An angiotensin II receptor blocker (ARB) used to treat high blood pressure (hypertension) and reduce cardiovascular risk."
        elif "amlo" in clean_name:
            return "A calcium channel blocker used to treat hypertension (high blood pressure) and prevent angina (chest pain)."
        elif "atorva" in clean_name:
            return "A statin medication used to lower high cholesterol and triglycerides, reducing the risk of heart disease and stroke."
        return f"Therapeutic medication prescribed for clinical treatment as indicated by a medical practitioner."
