import { getUsername, setUsername } from "../lib/storage";
import { validateUsername } from "../lib/url-filter";

const form = document.getElementById("options-form") as HTMLFormElement;
const usernameInput = document.getElementById("username") as HTMLInputElement;
const status = document.getElementById("status") as HTMLParagraphElement;

async function load(): Promise<void> {
  usernameInput.value = await getUsername();
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const error = validateUsername(usernameInput.value);
  if (error) {
    status.textContent = error;
    status.style.color = "#b00020";
    status.hidden = false;
    return;
  }

  await setUsername(usernameInput.value);
  status.textContent = "Saved.";
  status.style.color = "#0a7a28";
  status.hidden = false;
});

void load();
