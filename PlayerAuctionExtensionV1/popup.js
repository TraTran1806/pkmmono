// ==========================================
// THÔNG SỐ CẤU HÌNH MẶC ĐỊNH CHO PLAYERAUCTIONS
// ==========================================
const STORAGE_KEY = "paAutomationState";

const DEFAULT_CONFIG = {
  delayRenderMs: 4000,             // Thời gian chờ TinyMCE render và form cập nhật
  delayBetweenAccountsMs: 10000,   // Thời gian nghỉ giữa các account để tránh bot (10s)
  waitSuccessTimeoutMs: 35000,     // Thời gian tối đa chờ trang web tạo offer thành công (35s)
  serverName: "Main Server",       // Server mặc định cho Pokémon Go
  aftersaleProtection: "None",     // "None", "7 Days", "14 Days", "30 Days"
  offerDuration: "30 Days",        // "3 Days", "7 Days", "14 Days", "30 Days"
  defaultPassword: "Teamtoi273@",  // Mật khẩu giao tài khoản
  characterName: "Something",      // Character name
  regInfo: {
    firstName: "Tra",
    lastName: "Tran",
    phone: "0358755918",
    email: "trapkm10@gmail.com",
    city: "Hồ Chí Minh",
    country: "Vietnam"
  },
  extraInstruction: "",            // Để trống theo yêu cầu
  imageMethod: "gallery"           // "gallery" (Upload lên Gallery CDN) hoặc "base64" (nhúng Base64 trực tiếp)
};

function updateRunningUI(state) {
  const statusBox = document.getElementById("statusBox");
  const stopBtn = document.getElementById("stopBtn");

  if (state && state.status === "running" && Array.isArray(state.accounts)) {
    const idx = state.currentIndex || 0;
    const total = state.accounts.length;
    const acc = state.accounts[idx];
    const accLabel = acc ? acc.username : "";

    if (statusBox) {
      statusBox.style.display = "block";
      statusBox.textContent = `Đang chạy tự động: Acc ${Math.min(idx + 1, total)}/${total}${accLabel ? ` (${accLabel})` : ""}`;
    }
    if (stopBtn) {
      stopBtn.style.display = "block";
    }
  } else {
    if (stopBtn) {
      stopBtn.style.display = "none";
    }
  }
}

// UI Toggles & Load current automation status
document.addEventListener("DOMContentLoaded", () => {
  const toggleBtn = document.getElementById("settingsToggle");
  const panel = document.getElementById("settingsPanel");
  const icon = document.getElementById("toggleIcon");

  if (toggleBtn && panel) {
    toggleBtn.addEventListener("click", () => {
      const isOpen = panel.classList.toggle("open");
      icon.textContent = isOpen ? "▲" : "▼";
    });
  }

  // Hiển thị trạng thái nếu tiến trình tự động đang chạy
  chrome.storage.local.get([STORAGE_KEY], (res) => {
    const state = res ? res[STORAGE_KEY] : null;
    updateRunningUI(state);
  });

  // Lắng nghe cập nhật real-time khi đang mở popup
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === "local" && changes[STORAGE_KEY]) {
      updateRunningUI(changes[STORAGE_KEY].newValue);
    }
  });
});

// Nút Dừng Chạy
document.getElementById("stopBtn").addEventListener("click", async () => {
  await chrome.storage.local.set({
    [STORAGE_KEY]: { status: "idle", updatedAt: Date.now() }
  });

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab && tab.id) {
      chrome.tabs.sendMessage(tab.id, { action: "STOP_PA_AUTOMATION" }, () => {
        void chrome.runtime.lastError;
      });
    }
  } catch (e) {}

  const statusBox = document.getElementById("statusBox");
  if (statusBox) {
    statusBox.style.display = "block";
    statusBox.textContent = "Đã dừng tiến trình tạo offer tự động.";
  }
  const stopBtn = document.getElementById("stopBtn");
  if (stopBtn) stopBtn.style.display = "none";
});

// Nút Bắt Đầu Chạy
document.getElementById("fillBtn").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const inputValue = document.getElementById("dataInput").value.trim();

  if (!inputValue) {
    alert("Vui lòng dán danh sách tài khoản vào ô text!");
    return;
  }

  if (!tab || !tab.id) {
    alert("Không tìm thấy tab đang mở!");
    return;
  }

  // Thu thập cấu hình từ giao diện popup
  const config = JSON.parse(JSON.stringify(DEFAULT_CONFIG));

  const cfgChar = document.getElementById("cfgCharacterName");
  if (cfgChar && cfgChar.value.trim()) config.characterName = cfgChar.value.trim();

  const cfgFirst = document.getElementById("cfgFirstName");
  if (cfgFirst && cfgFirst.value.trim()) config.regInfo.firstName = cfgFirst.value.trim();

  const cfgLast = document.getElementById("cfgLastName");
  if (cfgLast && cfgLast.value.trim()) config.regInfo.lastName = cfgLast.value.trim();

  const cfgPhone = document.getElementById("cfgPhone");
  if (cfgPhone && cfgPhone.value.trim()) config.regInfo.phone = cfgPhone.value.trim();

  const cfgEmail = document.getElementById("cfgEmail");
  if (cfgEmail && cfgEmail.value.trim()) config.regInfo.email = cfgEmail.value.trim();

  const cfgCity = document.getElementById("cfgCity");
  if (cfgCity && cfgCity.value.trim()) config.regInfo.city = cfgCity.value.trim();

  const cfgCountry = document.getElementById("cfgCountry");
  if (cfgCountry && cfgCountry.value.trim()) config.regInfo.country = cfgCountry.value.trim();

  const cfgPass = document.getElementById("cfgPassword");
  if (cfgPass && cfgPass.value.trim()) config.defaultPassword = cfgPass.value.trim();

  const cfgServer = document.getElementById("cfgServer");
  if (cfgServer && cfgServer.value.trim()) config.serverName = cfgServer.value.trim();

  const cfgProt = document.getElementById("cfgProtection");
  if (cfgProt && cfgProt.value) config.aftersaleProtection = cfgProt.value;

  const cfgDur = document.getElementById("cfgDuration");
  if (cfgDur && cfgDur.value) config.offerDuration = cfgDur.value;

  const cfgImgMethod = document.getElementById("cfgImageMethod");
  if (cfgImgMethod && cfgImgMethod.value) config.imageMethod = cfgImgMethod.value;

  const cfgDelayRen = document.getElementById("cfgDelayRender");
  if (cfgDelayRen && cfgDelayRen.value) config.delayRenderMs = (parseInt(cfgDelayRen.value, 10) || 4) * 1000;

  const cfgDelayAcc = document.getElementById("cfgDelayAcc");
  if (cfgDelayAcc && cfgDelayAcc.value) config.delayBetweenAccountsMs = (parseInt(cfgDelayAcc.value, 10) || 10) * 1000;

  const lines = inputValue.split("\n").map((l) => l.trim()).filter((l) => l !== "");
  const accounts = [];

  for (const line of lines) {
    const parts = line.split("|").map((p) => p.trim());
    let sheetId = "";
    let username = "";
    let customPrice = "";
    let customTitle = "";

    if (parts.length >= 3) {
      // Dạng 3 phần: [sheetId HOẶC customTitle] | username | price
      // Ví dụ 1: 4428|david34815p|18.9
      // Ví dụ 2: #4428 Level 70, 380 Pokemon, 129 Shiny...|david34815p|18.9
      const firstPart = parts[0];
      username = parts[1];
      customPrice = parts[2].replace("$", "").trim();

      if (firstPart.includes(" ")) {
        customTitle = firstPart;
        const m = firstPart.match(/^#?(\d+)/);
        if (m) sheetId = m[1].padStart(4, "0");
      } else {
        sheetId = firstPart.replace(/^#/, "");
        if (/^\d+$/.test(sheetId)) {
          sheetId = sheetId.padStart(4, "0");
        }
      }
    } else if (parts.length === 2) {
      // Dạng 2 phần: [sheetId HOẶC customTitle] | username
      const firstPart = parts[0];
      username = parts[1];

      if (firstPart.includes(" ")) {
        customTitle = firstPart;
        const m = firstPart.match(/^#?(\d+)/);
        if (m) sheetId = m[1].padStart(4, "0");
      } else {
        sheetId = firstPart.replace(/^#/, "");
        if (/^\d+$/.test(sheetId)) {
          sheetId = sheetId.padStart(4, "0");
        }
      }
    } else {
      username = line;
    }
    accounts.push({ username, sheetId, customPrice, customTitle });
  }

  const runId = "run_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
  const newState = {
    status: "running",
    runId,
    accounts,
    currentIndex: 0,
    stage: "ready",
    config,
    waitUntil: 0,
    updatedAt: Date.now()
  };

  // Lưu trạng thái vào chrome.storage.local để KHÔNG MẤT tiến trình khi trang reload!
  await chrome.storage.local.set({ [STORAGE_KEY]: newState });
  updateRunningUI(newState);

  // Đảm bảo Main World Bridge đã được nạp vào tab
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      world: "MAIN",
      files: ["main_world.js"]
    });
  } catch (err) {
    console.warn("Lưu ý khi inject main_world.js:", err);
  }

  // Kiểm tra content_script.js đã sẵn sàng trong tab chưa; nếu chưa thì inject
  const isContentReady = await new Promise((resolve) => {
    chrome.tabs.sendMessage(tab.id, { action: "PING_PA_CONTENT" }, (resp) => {
      if (chrome.runtime.lastError || !resp || !resp.ok) {
        resolve(false);
      } else {
        resolve(true);
      }
    });
  });

  if (!isContentReady) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["content_script.js"]
      });
    } catch (err) {
      console.error("Không thể inject content_script.js:", err);
      alert("Không thể kết nối vào tab hiện tại. Hãy đảm bảo bạn đang ở trang member.playerauctions.com rồi F5 lại trang!");
      return;
    }
  }

  // Gửi lệnh bắt đầu ngay lập tức
  chrome.tabs.sendMessage(tab.id, { action: "START_PA_AUTOMATION", runId }, () => {
    void chrome.runtime.lastError;
  });

  setTimeout(() => {
    window.close();
  }, 800);
});
