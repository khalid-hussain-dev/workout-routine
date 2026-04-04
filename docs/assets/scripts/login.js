(() => {
  const auth = window.WorkoutAuth;
  if (!auth) return;

  const form = document.getElementById("login-form");
  const usernameInput = document.getElementById("login-username");
  const passwordInput = document.getElementById("login-password");
  const errorMessage = document.getElementById("login-error");

  if (!form || !usernameInput || !passwordInput || !errorMessage) return;

  const searchParams = new URLSearchParams(window.location.search || "");
  const nextTarget = auth.safeNextTarget(searchParams.get("next") || "index.html");
  const existingSession = auth.getSession();

  if (existingSession) {
    window.location.href = nextTarget;
    return;
  }

  function setError(message) {
    if (!message) {
      errorMessage.hidden = true;
      errorMessage.textContent = "";
      return;
    }

    errorMessage.hidden = false;
    errorMessage.textContent = message;
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    setError("");

    const result = auth.login(usernameInput.value, passwordInput.value);
    if (!result.ok) {
      setError(result.message || "Login failed.");
      passwordInput.select();
      return;
    }

    window.location.href = nextTarget;
  });
})();
