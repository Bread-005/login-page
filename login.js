document.addEventListener("DOMContentLoaded", async () => {

    if (!localStorage.getItem("login-page")) {
        const user = {
            name: "",
            token: "",
            message: "",
            password: "",
            isGuest: false
        }
        localStorage.setItem("login-page", JSON.stringify(user));
    }

    const API_URL = "https://hobby-projects-api.onrender.com";
    const TOAST_DURATION_MS = 4000;

    const storage = JSON.parse(localStorage.getItem("login-page"));

    function saveLocalStorage() {
        localStorage.setItem("login-page", JSON.stringify(storage));
    }

    const userNameInput = document.getElementById("username-input");
    const passwordInput = document.getElementById("password-input");
    const passwordRow = passwordInput.closest(".input-row");
    const confirmPasswordRow = document.getElementById("confirm-password-row");
    const confirmPasswordInput = document.getElementById("confirm-password-input");
    const loginButton = document.getElementById("login-page-login-button");
    const guestButton = document.getElementById("login-page-guest-button");
    const registerButton = document.getElementById("login-page-register-button");
    const loginMessage = document.getElementById("login-message");
    const loadingScreen = document.getElementById("loading-screen");
    const loginContainer = document.querySelector(".login");
    const pageTitle = document.getElementById("page-title");
    const loginForm =document.getElementById("login-form");
    const logoutButton = document.getElementById("logout-button");
    const loggedInInfo =document.getElementById("logged-in-info");

    if (!await databaseIsConnected()) {
        loadingScreen.querySelector("p").textContent = "Could not connect to server";
        return;
    }

    async function clearSession() {
        if (storage.token) {
            await deleteSession(storage.token);
        }
        storage.name = "";
        storage.token = "";
        storage.message = "";
        storage.password = "";
        saveLocalStorage();
    }

    loadingScreen.style.display = "none";
    loginContainer.style.display = "flex";

    if (storage.name && !storage.isGuest && !await sessionMatchesUser()) {
        await clearSession();
    }

    if (storage.name) {
        showLoggedIn(storage.name);
        loginMessage.textContent = storage.message;
    }

    const userNames = [];
    const users = await fetchUsers();
    for (const user of users) {
        userNames.push(user.name);
    }

    function updateButtons() {
        const hasName = Boolean(userNameInput.value);
        const isExistingUser = userNames.includes(userNameInput.value);
        loginButton.style.display = hasName && isExistingUser ? "" : "none";
        guestButton.style.display = hasName && !isExistingUser ? "" : "none";
        registerButton.style.display = hasName && !isExistingUser ? "" : "none";
    }

    function updatePasswordRows() {
        const display = userNameInput.value ? "" : "none";
        passwordRow.style.display = display;
        confirmPasswordRow.style.display = display;
    }

    updateButtons();
    updatePasswordRows();

    userNameInput.addEventListener("input", () => {
        if (userNames.includes(userNameInput.value)) {
            loginMessage.textContent = "Username exists (might be yours)";
            confirmPasswordRow.style.visibility = "hidden";
        } else {
            loginMessage.textContent = "";
            confirmPasswordRow.style.visibility = "visible";
        }
        updateButtons();
        updatePasswordRows();
    });

    for (const toggleButton of document.querySelectorAll(".toggle-password")) {
        toggleButton.addEventListener("click", () => {
            const input = toggleButton.previousElementSibling;
            const icon = toggleButton.querySelector("i");
            const isHidden = input.type === "password";
            input.type = isHidden ? "text" : "password";
            icon.className = isHidden ? "fa-solid fa-eye-slash" : "fa-solid fa-eye";
            toggleButton.setAttribute("aria-label", isHidden ? "Hide password" : "Show password");
        });
    }

    function showLoggedIn(name) {
        loggedInInfo.textContent = "Logged in as: " + name;
        loggedInInfo.style.display = "";
        loginForm.style.display = "none";
        pageTitle.textContent = "Project Selection Page";
        logoutButton.style.display = "";
        const redirectDiv = document.querySelector(".redirect-div");
        redirectDiv.classList.add("visible");
        redirectDiv.classList.toggle("guest", storage.isGuest);
    }

    logoutButton.addEventListener("click", async () => {
        await clearSession();
        location.reload();
    });

    guestButton.addEventListener("click", () => {
        storage.name = userNameInput.value;
        storage.isGuest = true;
        saveLocalStorage();
        showLoggedIn(storage.name);
        showToast("You successfully login as guest " + storage.name, "success");
    });

    registerButton.addEventListener("click", async () => {
        if (!passwordInput.value) {
            showToast("Please enter a password", "error");
            return;
        }

        if (passwordInput.value !== confirmPasswordInput.value) {
            showToast("Passwords do not match", "error");
            return;
        }

        const user = {
            name: userNameInput.value,
            password: passwordInput.value
        }

        await fetch(API_URL + '/users/create', {
            method: "POST",
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(user)
        });
        const updatedUsers = await fetchUsers();
        const createdUser = updatedUsers.find(user => user.name === userNameInput.value);
        await startUserSession(createdUser, "You successfully created a new account");
    });

    async function startUserSession(user, toastMessage) {
        const session = await createSession(user.name);
        storage.name = user.name;
        storage.token = session.token;
        storage.isGuest = false;
        storage.password = user.password;
        storage.message = "Select a website down below to visit";
        loginMessage.textContent = storage.message;

        await updateLastLogin(user.name);
        saveLocalStorage();
        showLoggedIn(user.name);
        showToast(toastMessage, "success");
    }

    loginButton.addEventListener("click", async () => {
        const user = users.find(user => user.name === userNameInput.value);

        const response = await fetch(API_URL + '/users/check-password', {
            method: "POST",
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({inputPassword: passwordInput.value, databasePassword: user.password})
        });
        const data = await response.json();
        if (!data.isValid) {
            loginMessage.innerHTML = "Incorrect password <br> If you have forgotten your password, message Bread (brot5) on discord.";
            return;
        }
        await startUserSession(user, "You successfully logged in as " + user.name);
    });

    const isLocalhost = location.hostname === "localhost";

    const projects = [
        {local: "clocktower-homebrew-collection", public: "Clocktower-Homebrew-Collection"},
        {local: "grimoire-of-lies", public: "Grimoire-of-Lies", isGuestAllowed: true},
        {local: "rps-advanced", public: "rock-paper-scissors-advanced"},
        {local: "der-dummste-fliegt", public: "der-dummste-fliegt", isGuestAllowed: true}
    ]

    for (const project of projects) {
        document.getElementById(project.local + "-button").addEventListener("click", () => {
            if (storage.isGuest && !project.isGuestAllowed) {
                return;
            }

            if (isLocalhost) {
                window.location = "http://localhost:63342/" + project.local + "/index.html";
            } else {
                window.location = "https://bread-005.github.io/" + project.public + "/index.html";
            }
        });
    }

    // document.getElementById("wherewolf-button").addEventListener("click", () => {
    //     window.location = "https://bread-005.github.io/wherewolf-project/index.html";
    // });

    function showToast(message, type) {
        const toast = document.createElement("div");
        toast.className = "toast " + type;
        toast.textContent = message;
        toast.style.setProperty("--toast-duration", TOAST_DURATION_MS + "ms");
        document.getElementById("toast-container").appendChild(toast);
        setTimeout(() => toast.remove(), TOAST_DURATION_MS);
    }

    async function createSession(name) {
        const response = await fetch(API_URL + '/session/create', {
            method: "POST",
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({name})
        });
        return response.json();
    }

    async function sessionMatchesUser() {
        if (!storage.token) {
            return false;
        }

        const response = await fetch(API_URL + '/session/verify', {
            method: "POST",
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({token: storage.token})
        });
        const session = await response.json();
        return session.isValid && session.name === storage.name;
    }

    async function deleteSession(token) {
        await fetch(API_URL + '/session/delete', {
            method: "POST",
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({token})
        });
    }

    async function fetchUsers() {
        const response = await fetch(API_URL + '/users');
        return response.json();
    }

    async function updateLastLogin(name) {
        await fetch(API_URL + '/users/update/' + name, {
            method: "PUT",
            headers: {'Content-Type': 'application/json'}
        });
    }

    async function databaseIsConnected() {
        try {
            const response = await fetch(API_URL);
            return response.ok;
        } catch (err) {
            return false;
        }
    }
});
