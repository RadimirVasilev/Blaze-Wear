// ============================================================
// verify-code.js — BlazeWear Email Code Verification
// Използва се и за регистрация, и за вход.
// ============================================================
document.addEventListener("DOMContentLoaded", async () => {
  const sb = window.sb || window.supabaseClient;

  const form = document.getElementById("verifyCodeForm");
  const codeInput = document.getElementById("verifyCodeInput");
  const codeError = document.getElementById("verifyCodeError");
  const verifyBtn = document.getElementById("verifyCodeBtn");
  const resendBtn = document.getElementById("resendCodeBtn");
  const message = document.getElementById("verifyMessage");
  const emailText = document.getElementById("verifyEmailText");
  const title = document.getElementById("verifyTitle");
  const subtitle = document.getElementById("verifySubtitle");

  const loadingModal = document.getElementById("codeLoadingModal");
  const loadingTitle = document.getElementById("codeLoadingTitle");
  const loadingText = document.getElementById("codeLoadingText");

  if (!sb || !form) return;

  const params = new URLSearchParams(window.location.search);
  const pendingRaw = sessionStorage.getItem("bw_pending_auth");
  let pending = null;

  try {
    pending = pendingRaw ? JSON.parse(pendingRaw) : null;
  } catch (_) {
    pending = null;
  }

  const mode = params.get("mode") || pending?.mode || "login";
  const email = (params.get("email") || pending?.email || "").trim().toLowerCase();
  const preferredVerifyType = pending?.verifyType || (mode === "register" ? "signup" : "email");

  if (!email) {
    showMessage("Липсва имейл за потвърждение. Върни се към вход или регистрация.");
    disableForm(true);
    return;
  }

  if (emailText) emailText.textContent = email;

  if (mode === "register") {
    if (title) title.textContent = "Потвърди регистрацията";
    if (subtitle) subtitle.textContent = "Въведи кода, който изпратихме на имейла ти, за да активираш акаунта.";
  } else {
    if (title) title.textContent = "Потвърди входа";
    if (subtitle) subtitle.textContent = "Паролата е вярна. Въведи кода от имейла, за да влезеш в акаунта.";
  }

  codeInput?.focus();

  function clearErrors() {
    if (codeError) codeError.textContent = "";
    if (message) {
      message.textContent = "";
      message.className = "";
    }
  }

  function showMessage(text, isSuccess = false) {
    if (!message) return;
    message.textContent = text;
    message.className = isSuccess ? "auth-success" : "auth-error";
  }

  function setVerifyButton(isLoading, text = "Потвърди кода") {
    if (!verifyBtn) return;
    verifyBtn.disabled = isLoading;
    verifyBtn.textContent = text;
  }

  function disableForm(disabled) {
    if (codeInput) codeInput.disabled = disabled;
    if (verifyBtn) verifyBtn.disabled = disabled;
    if (resendBtn) resendBtn.disabled = disabled;
  }

  function openLoading(titleText, bodyText) {
    if (loadingTitle) loadingTitle.textContent = titleText;
    if (loadingText) loadingText.textContent = bodyText;
    if (!loadingModal) return;
    loadingModal.classList.add("is-open");
    loadingModal.setAttribute("aria-hidden", "false");
  }

  function closeLoading() {
    if (!loadingModal) return;
    loadingModal.classList.remove("is-open");
    loadingModal.setAttribute("aria-hidden", "true");
  }

  async function ensureProfile() {
    const { data: userData } = await sb.auth.getUser();
    const user = userData?.user;
    if (!user) return;

    const { error } = await sb
      .from("profiles")
      .upsert(
        [
          {
            id: user.id,
            email: user.email,
            role: 0,
          }
        ],
        { onConflict: "id" }
      );

    if (error) {
      console.error("Profile upsert error:", error);
    }
  }

  async function verifyWithType(token, type) {
    return await sb.auth.verifyOtp({
      email,
      token,
      type,
    });
  }

  async function verifyCode(token) {
    const typesToTry = [];

    if (preferredVerifyType) typesToTry.push(preferredVerifyType);
    if (mode === "register") {
      typesToTry.push("signup", "email");
    } else {
      typesToTry.push("email");
    }

    const uniqueTypes = [...new Set(typesToTry)];
    let lastError = null;

    for (const type of uniqueTypes) {
      const { data, error } = await verifyWithType(token, type);
      if (!error) return { data, type };
      lastError = error;
    }

    throw lastError || new Error("Кодът не може да бъде проверен.");
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearErrors();

    const code = (codeInput?.value || "").replace(/\s+/g, "").trim();

    if (!code) {
      if (codeError) codeError.textContent = "Въведи кода от имейла.";
      return;
    }

    if (code.length < 6) {
      if (codeError) codeError.textContent = "Кодът трябва да е поне 6 символа.";
      return;
    }

    setVerifyButton(true, "Проверка...");
    disableForm(true);
    openLoading("Проверяваме кода...", "Моля, изчакайте няколко секунди.");

    try {
      await verifyCode(code);
      await ensureProfile();

      sessionStorage.removeItem("bw_pending_auth");

      openLoading("Кодът е потвърден успешно!", "Влизате в акаунта си...");
      showMessage("Кодът е потвърден успешно!", true);

      setTimeout(() => {
        location.href = "profile.html";
      }, 900);
    } catch (error) {
      console.error(error);
      closeLoading();
      showMessage("Кодът е невалиден или е изтекъл. Моля, опитайте отново.");
      disableForm(false);
      setVerifyButton(false);
      codeInput?.focus();
      codeInput?.select();
    }
  });

  if (resendBtn) {
    resendBtn.addEventListener("click", async () => {
      clearErrors();
      resendBtn.disabled = true;
      resendBtn.textContent = "Изпращане...";

      try {
        if (mode === "register" && preferredVerifyType === "signup") {
          const { error } = await sb.auth.resend({
            type: "signup",
            email,
          });
          if (error) throw error;
        } else {
          const { error } = await sb.auth.signInWithOtp({
            email,
            options: {
              shouldCreateUser: false,
            },
          });
          if (error) throw error;

          sessionStorage.setItem("bw_pending_auth", JSON.stringify({
            mode,
            email,
            verifyType: "email",
            createdAt: Date.now(),
          }));
        }

        showMessage("Изпратихме нов код на имейла ти.", true);
      } catch (error) {
        console.error(error);
        showMessage(error.message || "Не успяхме да изпратим нов код.");
      } finally {
        resendBtn.disabled = false;
        resendBtn.textContent = "Изпрати нов код";
      }
    });
  }
});
