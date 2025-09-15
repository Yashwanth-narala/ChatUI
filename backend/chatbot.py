import google.generativeai as genai
import os
from dotenv import load_dotenv

load_dotenv()
genai.configure(api_key=os.getenv("AIzaSyA0Fs9c_dIK4sn1q_mutFmQTBiRJ1g8j-g"))

model = genai.GenerativeModel("gemini-1.5-flash")
chat = model.start_chat(history=[])

while True:
    user_input = input("You: ")
    if user_input.lower() in ["exit", "quit", "bye"]:
        print("Chat ended. Goodbye!")
        break
    response = chat.send_message(user_input)
    print("Bot:", response.text)
