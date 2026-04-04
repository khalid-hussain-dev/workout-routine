(() => {
  const SESSION_KEY = "kh-auth-session-v1";
  const USERS = [
    {
      username: "sheikhkhalidhussain",
      password: "skhf2004",
      name: "Khalid Hussain",
      role: "editor",
      role_label: "Full Access",
    },
    {
      username: "Tester",
      password: "Testing1234",
      name: "Tester",
      role: "viewer",
      role_label: "View Only",
    },
  ];

  function getStorage() {
    try {
      if (!window.localStorage) return null;
      return window.localStorage;
    } catch (error) {
      return null;
    }
  }

  function safeJsonParse(rawValue, fallback) {
    try {
      return JSON.parse(rawValue);
    } catch (error) {
      return fallback;
    }
  }

  function getSession() {
    const storage = getStorage();
    if (!storage) return null;
    const session = safeJsonParse(storage.getItem(SESSION_KEY) || "null", null);
    if (!session || !session.username || !session.role) return null;
    return session;
  }

  function saveSession(user) {
    const storage = getStorage();
    if (!storage) return null;

    const session = {
      username: user.username,
      name: user.name,
      role: user.role,
      role_label: user.role_label,
      login_at: new Date().toISOString(),
    };

    storage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  }

  function logout() {
    const storage = getStorage();
    if (storage) storage.removeItem(SESSION_KEY);
    window.location.href = "login.html";
  }

  function login(username, password) {
    for (let index = 0; index < USERS.length; index += 1) {
      const user = USERS[index];
      if (user.username === username && user.password === password) {
        return {
          ok: true,
          session: saveSession(user),
        };
      }
    }

    return {
      ok: false,
      message: "Invalid username or password.",
    };
  }

  function fileNameFromPath(pathname) {
    const parts = String(pathname || "").split("/");
    const fileName = parts[parts.length - 1];
    return fileName || "index.html";
  }

  function currentTarget() {
    const fileName = fileNameFromPath(window.location.pathname);
    const search = window.location.search || "";
    const hash = window.location.hash || "";
    return `${fileName}${search}${hash}`;
  }

  function safeNextTarget(value) {
    const candidate = String(value || "").trim();
    if (!candidate) return "index.html";
    if (candidate.indexOf("://") !== -1) return "index.html";
    if (candidate.indexOf("\\") !== -1) return "index.html";
    if (candidate.charAt(0) === "/") return "index.html";
    if (candidate.indexOf("..") !== -1) return "index.html";
    return candidate;
  }

  function loginUrlForCurrentPage() {
    return `login.html?next=${encodeURIComponent(currentTarget())}`;
  }

  function requireAuth() {
    if (getSession()) return true;
    window.location.href = loginUrlForCurrentPage();
    return false;
  }

  function applyPageAuth() {
    const session = getSession();
    if (!session) return null;

    document.body.setAttribute("data-user-role", session.role);
    if (session.role === "viewer") {
      document.body.classList.add("auth-view-only");
    } else {
      document.body.classList.remove("auth-view-only");
    }

    const nameTargets = document.querySelectorAll("[data-auth-name]");
    for (let index = 0; index < nameTargets.length; index += 1) {
      nameTargets[index].textContent = session.name;
    }

    const roleTargets = document.querySelectorAll("[data-auth-role]");
    for (let index = 0; index < roleTargets.length; index += 1) {
      roleTargets[index].textContent = session.role_label;
    }

    const logoutTargets = document.querySelectorAll("[data-auth-logout]");
    for (let index = 0; index < logoutTargets.length; index += 1) {
      logoutTargets[index].onclick = logout;
    }

    return session;
  }

  window.WorkoutAuth = {
    applyPageAuth,
    getSession,
    login,
    logout,
    requireAuth,
    safeNextTarget,
  };
})();
