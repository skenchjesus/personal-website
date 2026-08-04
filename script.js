document.getElementById("year").textContent = new Date().getFullYear();

const toggle = document.getElementById("theme-toggle");
const prefersDark = window.matchMedia("(prefers-color-scheme: dark)");

function currentTheme() {
  return (
    document.documentElement.getAttribute("data-theme") ||
    (prefersDark.matches ? "dark" : "light")
  );
}

function updateToggleIcon() {
  toggle.textContent = currentTheme() === "dark" ? "☀" : "☾";
}

toggle.addEventListener("click", () => {
  const next = currentTheme() === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("theme", next);
  updateToggleIcon();
});

updateToggleIcon();

document.querySelectorAll(".project-title").forEach((el) => {
  el.addEventListener("mousemove", (e) => {
    const rect = el.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    el.style.setProperty("--mx", `${x}%`);
    el.style.setProperty("--my", `${y}%`);
  });
});

const form = document.getElementById("contact-form");
const status = document.getElementById("form-status");

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const button = form.querySelector("button");
  status.textContent = "";
  button.disabled = true;

  try {
    const res = await fetch(form.action, {
      method: "POST",
      body: new FormData(form),
      headers: { Accept: "application/json" },
    });

    if (res.ok) {
      status.textContent = "Thanks — your message has been sent.";
      form.reset();
    } else {
      status.textContent = "Something went wrong. Please try again.";
    }
  } catch (err) {
    status.textContent = "Something went wrong. Please try again.";
  } finally {
    button.disabled = false;
  }
});
