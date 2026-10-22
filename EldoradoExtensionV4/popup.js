// ==========================================
// THÔNG SỐ CẤU HÌNH THỜI GIAN (ĐƠN VỊ: MILLISECONDS - 1000 = 1s)
// ==========================================
const APP_CONFIG = {
  delayImageUploadMs: 6000,        // Thời gian chờ upload ảnh xong trước khi nhấn Place offer
  delayBetweenAccountsMs: 8000,    // Thời gian nghỉ giữa các account để tránh bot
  waitSuccessTimeoutMs: 30000,     // Thời gian tối đa chờ trang web tạo offer thành công
  fillOptionalDropdowns: true      // true: Vẫn chọn dropdown optional và điền input mới; false: Chỉ điền input bắt buộc, bỏ qua dropdown optional
};

document.getElementById("fillBtn").addEventListener("click", async () => {
  let [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let inputValue = document.getElementById("dataInput").value.trim();

  if (!inputValue) {
    alert("Vui lòng dán dữ liệu vào ô text!");
    return;
  }

  let lines = inputValue.split("\n").map(l => l.trim()).filter(l => l !== "");
  let accounts = [];

  for (let line of lines) {
    let parts = line.split("|");
    let sheetId = "";
    let username = "";
    if (parts.length === 2) {
      sheetId = parts[0].trim();
      // Đảm bảo ID luôn có 4 chữ số (ví dụ: 3 -> 0003, 123 -> 0123)
      if (/^\d+$/.test(sheetId)) {
        sheetId = sheetId.padStart(4, '0');
      }
      username = parts[1].trim();
    } else {
      username = line;
    }
    accounts.push({ username, sheetId });
  }

  chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: runEldoradoAutomation,
    args: [accounts, APP_CONFIG],
  });

  // Đóng popup sau khi click
  window.close();
});

function runEldoradoAutomation(accountsInput, config) {
  let parsed = null;
  let currentSheetId = "";
  // ==========================================
  // 1. TRÍCH XUẤT 3 THÀNH PHẦN (USERNAME, TITLE, BODY)
  // ==========================================
  function parseData(str) {
    let lines = str
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l !== "");

    if (lines.length < 3) {
      console.error(
        "Dữ liệu không đủ số dòng (cần ít nhất Username, Title và thông tin Body).",
      );
      return null;
    }

    let username = lines[0];
    let title = lines[1];
    let bodyRawText = lines.slice(2).join("\n");

    let data = {};
    let lastKey = null;
    for (let i = 2; i < lines.length; i++) {
      let line = lines[i];
      let index = line.indexOf(":");
      if (index !== -1) {
        let key = line.substring(0, index).trim();
        let val = line.substring(index + 1).trim();
        data[key] = val;
        lastKey = key;
      } else if (lastKey) {
        if (line.startsWith(",")) {
          data[lastKey] += line;
        } else {
          data[lastKey] += " " + line;
        }
      }
    }

    return { username, title, bodyRawText, data };
  }


  // ==========================================
  // 2. CÔNG CỤ HỖ TRỢ AUTOMATION (WAIT & DELAY)
  // ==========================================
  const delay = (ms) => new Promise((r) => setTimeout(r, ms));

  const waitForElement = (selector, timeout = 8000) => {
    return new Promise((resolve) => {
      if (document.querySelector(selector)) {
        return resolve(document.querySelector(selector));
      }
      const observer = new MutationObserver(() => {
        if (document.querySelector(selector)) {
          observer.disconnect();
          resolve(document.querySelector(selector));
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
      setTimeout(() => {
        observer.disconnect();
        resolve(null);
      }, timeout);
    });
  };

  // ==========================================
  // 3. BỘ MAPPER LOGIC VÀ TÍNH GIÁ
  // ==========================================
  function mapLevel(raw_level) {
    let lvl = parseInt(raw_level) || 0;
    if (lvl >= 80) return "Level 80";
    if (lvl >= 70) return "Level 70-79";
    if (lvl >= 60) return "Level 60-70";
    if (lvl >= 50) return "Level 50-60";
    if (lvl >= 40) return "Level 40-50";
    if (lvl >= 30) return "Level 30-40";
    if (lvl >= 20) return "Level 20-30";
    if (lvl >= 10) return "Level 10-20";
    return "Level 0-10";
  }

  function mapItems(raw_quantity) {
    let qty = parseInt(raw_quantity) || 0;
    if (qty >= 500) return "500+";
    if (qty >= 400) return "400-499";
    if (qty >= 300) return "300-399";
    if (qty >= 200) return "200-299";
    if (qty >= 100) return "100-199";
    return "0-99";
  }

  function mapLegendaryPokemons(raw_quantity) {
    let qty = parseInt(raw_quantity) || 0;
    if (qty >= 200) return "200+";
    if (qty >= 150) return "150-199";
    if (qty >= 100) return "100-149";
    if (qty >= 75) return "75-99";
    if (qty >= 50) return "50-74";
    if (qty >= 25) return "25-49";
    return "0-24";
  }

  function mapMythicalPokemons(raw_quantity) {
    let qty = parseInt(raw_quantity) || 0;
    if (qty >= 50) return "50+";
    if (qty >= 20) return "20-49";
    if (qty >= 10) return "10-19";
    if (qty >= 5) return "5-9";
    return "0-4";
  }

  function mapStardust(amount) {
    let amt = parseInt(amount) || 0;
    if (amt >= 10000000) return "10M+";
    if (amt >= 7000000) return "7M-9.99M";
    if (amt >= 5000000) return "5M-6.99M";
    if (amt >= 1000000) return "1M-4.99M";
    if (amt >= 500000) return "500K-999K";
    return "0-499K";
  }

  function mapHundoPokemons(raw_quantity) {
    let qty = parseInt(raw_quantity) || 0;
    if (qty >= 200) return "200+";
    if (qty >= 150) return "150-199";
    if (qty >= 100) return "100-149";
    if (qty >= 75) return "75-99";
    if (qty >= 50) return "50-74";
    if (qty >= 25) return "25-49";
    return "0-24";
  }

  function mapTeam(team_name) {
    if (!team_name) return "Other";
    if (team_name.includes("Instinct")) return "Instinct";
    if (team_name.includes("Mystic")) return "Mystic";
    if (team_name.includes("Valor")) return "Valor";
    return "Other";
  }

  function mapPokeCoins(amount) {
    const amt = parseInt(amount, 10) || 0;
    if (amt >= 50000) return "50K+";
    if (amt >= 10000) return "10K-49.99K";
    if (amt >= 5000) return "5K-9.99K";
    if (amt >= 1000) return "1K-4.99K";
    return "0-999";
  }

  function mapOriginalEmail() {
    return "No";
  }

  function mapShinyPokemons(rawQuantity) {
    const qty = parseInt(rawQuantity, 10) || 0;
    if (qty >= 200) return "200+";
    if (qty >= 150) return "150-199";
    if (qty >= 100) return "100-149";
    if (qty >= 75) return "75-99";
    if (qty >= 50) return "50-74";
    if (qty >= 25) return "25-49";
    return "0-24";
  }

  /* ==========================================
     HÀM TÍNH GIÁ CŨ (ĐÃ ĐƯỢC COMMENT LẠI ĐỂ ROLLBACK KHI CẦN)
     ==========================================
  function calculatePrice(titleText, parsedData) {
    let cleanStr = titleText
      .toLowerCase()
      .replace(/\u00A0/g, " ")
      .replace(/\n/g, " ")
      .replace(/,/g, " ");

    // 1. Tính Year Bonus
    let bBonus = 0;
    if (cleanStr.includes("account 2016") || cleanStr.includes("acc 2016"))
      bBonus = 0.5;
    else if (cleanStr.includes("account 2017") || cleanStr.includes("acc 2017"))
      bBonus = 0.4;
    else if (cleanStr.includes("account 2018") || cleanStr.includes("acc 2018"))
      bBonus = 0.3;
    else if (cleanStr.includes("account 2019") || cleanStr.includes("acc 2019"))
      bBonus = 0.2;

    // 2. Tính Level Bonus
    let cBonus = 0;
    let lvlMatch = cleanStr.match(/(?:level|lv)\s*(\d+)/);
    let lvlNum = lvlMatch ? parseInt(lvlMatch[1], 10) : 0;
    if (lvlNum > 0) {
      if (lvlNum < 30) cBonus = -0.2;
      else if (lvlNum >= 40 && lvlNum <= 48) cBonus = 0.1;
      else if (lvlNum === 49) cBonus = 0.3;
      else if (lvlNum === 50) cBonus = 1.0;
      else if (lvlNum === 51) cBonus = 1.1;
      else if (lvlNum >= 52 && lvlNum <= 58) cBonus = 1.5;
      else if (lvlNum === 59) cBonus = 1.7;
      else if (lvlNum === 60) cBonus = 2.0;
      else if (lvlNum === 61) cBonus = 2.1;
      else if (lvlNum >= 62 && lvlNum <= 68) cBonus = 2.5;
      else if (lvlNum === 69) cBonus = 2.7;
      else if (lvlNum >= 70) cBonus = 3.0;
    }

    // 3. Tính Pokemon Bonus
    let dBonus = 0;
    let pkmMatch = cleanStr.match(/(\d+)\s*(?:pokemon|pkm)/);
    let pkmNum = pkmMatch ? parseInt(pkmMatch[1], 10) : 0;
    if (pkmMatch) {
      if (pkmNum < 100) dBonus = -0.2;
      else if (pkmNum >= 250 && pkmNum < 400) dBonus = 0.1;
      else if (pkmNum >= 400) dBonus = 0.2;
    }

    // 4. Tính Bag Bonus
    let bagBonus = 0;
    let bagMatch =
      cleanStr.match(/bag items\s*(\d+)/) || cleanStr.match(/bag\s*(\d+)/);
    let bagNum = bagMatch ? parseInt(bagMatch[1], 10) : 0;
    let hasStardust = cleanStr.includes("stardust");
    if (bagMatch) {
      if (bagNum >= 800 && hasStardust) bagBonus = 0.2;
      else if (bagNum >= 800) bagBonus = 0.1;
      else if (bagNum >= 750 && hasStardust) bagBonus = 0.1;
    }

    // 5. Tính Ultra Beast / Mythical Bonus
    let ubMatch = cleanStr.match(/(\d+)\s*ultra beasts iv 100/);
    let vUb = ubMatch ? parseInt(ubMatch[1], 10) : 0;
    let mythMatch = cleanStr.match(/(\d+)\s*mythical iv 100/);
    let vMyth = mythMatch ? parseInt(mythMatch[1], 10) : 0;
    let ubMythBonus = (vUb + vMyth) * 0.2;

    // ==========================================
    // --- PHẦN FIX LỖI BASE PRICE TÍNH TOTAL ITEMS ---
    // ==========================================
    const getCount = (regex) => {
      let match = cleanStr.match(regex);
      return match ? parseInt(match[1], 10) : 0;
    };

    // Lấy chính xác từng loại Item với phủ định (lookahead) để tránh bắt chéo
    let shinyCount = getCount(/(\d+)\s*shiny(?!\s*legend)/);
    let legendCount = getCount(/(\d+)\s*legend(?!\s*iv)/);
    let iv100Count = getCount(/(\d+)\s*iv\s*100/);
    let shinyLegendCount = getCount(/(\d+)\s*shiny\s*legend/);
    let shadowLegendCount = getCount(/(\d+)\s*shadow\s*legend/);
    let legendIv100Count = getCount(/(\d+)\s*legend\s*iv\s*100/);

    // Tính Cột A (TỔNG ITEMS) giống hệt trong Sheet
    let totalItems =
      shinyCount +
      legendCount +
      iv100Count +
      shinyLegendCount +
      shadowLegendCount +
      legendIv100Count;

    // Ưu tiên dùng biến "Tổng Items" truyền vào (nếu có), không thì dùng số tự bóc tách được
    if (parsedData && parsedData["Tổng Items"]) {
      totalItems = parseInt(parsedData["Tổng Items"], 10) || totalItems;
    }

    // Tính basePrice dựa vào Total Items
    let basePrice = 3 + (totalItems - 5) * 0.1;

    // 6. Tính Tổng Cuối
    let total = basePrice + bBonus + cBonus + dBonus + bagBonus + ubMythBonus;
    return Number(Math.max(0, total).toFixed(2)).toString();
  }
  */

  function calculatePrice(titleText, parsedData) {
    let _raw = (titleText || "").toLowerCase();
    let _c1 = _raw.replace(/\u00A0/g, " ");
    let _c2 = _c1.replace(/\n/g, " ");
    let _clean = _c2.replace(/,/g, " ").replace(/\s+/g, " ").trim();

    // 1. _bBonus (Year Bonus)
    let _bBonus = 0;
    if (
        _clean.includes("account 2016") || _clean.includes("acc 2016") ||
        _clean.includes("account 2017") || _clean.includes("acc 2017") ||
        _clean.includes("account 2018") || _clean.includes("acc 2018") ||
        _clean.includes("account 2019") || _clean.includes("acc 2019")
    ) {
        _bBonus = 0.7;
    }

    // 2. _cBonus (Level)
    let _lvlNum = 0;
    let lvlMatch = _clean.match(/(?:level|lv)\s*(\d+)/);
    if (lvlMatch) {
        _lvlNum = parseInt(lvlMatch[1], 10);
    }
    let _cBonus = 0;
    if (_lvlNum > 0) {
        if (_lvlNum < 30) _cBonus = -0.2;
        else if (_lvlNum >= 40 && _lvlNum <= 48) _cBonus = 0.1;
        else if (_lvlNum === 49) _cBonus = 0.3;
        else if (_lvlNum === 50) _cBonus = 1.0;
        else if (_lvlNum === 51) _cBonus = 1.1;
        else if (_lvlNum >= 52 && _lvlNum <= 58) _cBonus = 1.5;
        else if (_lvlNum === 59) _cBonus = 1.7;
        else if (_lvlNum === 60) _cBonus = 2.0;
        else if (_lvlNum === 61) _cBonus = 2.1;
        else if (_lvlNum >= 62 && _lvlNum <= 68) _cBonus = 2.5;
        else if (_lvlNum === 69) _cBonus = 2.7;
        else if (_lvlNum >= 70) _cBonus = 3.0;
    }

    // 3. _dBonus (Pokemon Count)
    let _txtPkm = _clean.replace(/\bpkm\b/g, "pokemon");
    let pkmMatch = _txtPkm.match(/(\d+)\s*pokemon/);
    let _pkmNum = pkmMatch ? parseInt(pkmMatch[1], 10) : 0;
    let _dBonus = 0;
    if (pkmMatch) {
        if (_pkmNum < 100) _dBonus = -0.2;
        else if (_pkmNum >= 250 && _pkmNum < 400) _dBonus = 0.1;
        else if (_pkmNum >= 400) _dBonus = 0.2;
    }

    // 4. _bagBonus
    let bagMatch = _clean.match(/bag items\s*(\d+)/) || _clean.match(/bag\s*(\d+)/);
    let _bagNum = bagMatch ? parseInt(bagMatch[1], 10) : 0;
    let _hasStardust = _clean.includes("stardust");
    let _bagBonus = 0;
    if (bagMatch) {
        if (_bagNum >= 800 && _hasStardust) _bagBonus = 0.2;
        else if (_bagNum >= 800) _bagBonus = 0.1;
        else if (_bagNum >= 750 && _hasStardust) _bagBonus = 0.1;
    }

    // 5. _ubMythBonus
    let ubMatch = _clean.match(/(\d+)\s*ultra beasts iv 100/);
    let _vUb = ubMatch ? parseInt(ubMatch[1], 10) : 0;
    let mythMatch = _clean.match(/(\d+)\s*mythical iv 100/);
    let _vMyth = mythMatch ? parseInt(mythMatch[1], 10) : 0;
    let _ubMythBonus = (_vUb + _vMyth) * 0.2;

    // Tính Cột A (TỔNG ITEMS) giống Sheet cũ
    const getCount = (regex) => {
      let match = _clean.match(regex);
      return match ? parseInt(match[1], 10) : 0;
    };
    let shinyCount = getCount(/(\d+)\s*shiny(?!\s*legend)/);
    let legendCount = getCount(/(\d+)\s*legend(?!\s*iv)/);
    let iv100Count = getCount(/(\d+)\s*iv\s*100/);
    let shinyLegendCount = getCount(/(\d+)\s*shiny\s*legend/);
    let shadowLegendCount = getCount(/(\d+)\s*shadow\s*legend/);
    let legendIv100Count = getCount(/(\d+)\s*legend\s*iv\s*100/);
    
    let a2TotalItems = shinyCount + legendCount + iv100Count + shinyLegendCount + shadowLegendCount + legendIv100Count;
    // Ưu tiên dùng biến "Tổng Items" truyền vào từ JSON (nếu có)
    if (parsedData && parsedData["Tổng Items"]) {
        a2TotalItems = parseInt(parsedData["Tổng Items"], 10) || a2TotalItems;
    }

    // _base
    let _base = 3 + (a2TotalItems - 5) * 0.1;

    // _res1
    let _res1 = _base + _bBonus + _cBonus + _dBonus + _bagBonus + _ubMythBonus;

    // Các thành phần regex bổ sung cho _res2 và _ratio
    let _textForRegex = _clean
        .replace(/shiny legend/g, "shinyleg")
        .replace(/shadow legend/g, "shadowleg")
        .replace(/legend iv 100/g, "legendiv");
    
    const extractRegex = (regexStr) => {
        let match = _textForRegex.match(new RegExp("(\\d+)\\s*" + regexStr + "\\b"));
        return match ? parseInt(match[1], 10) : 0;
    };

    let _legend = extractRegex("legend");
    let _shiny = extractRegex("shiny");
    let _shinyLeg = extractRegex("shinyleg");
    let _shadowLeg = extractRegex("shadowleg");

    // _res2
    let _res2_raw = 9.3 - ((59 - a2TotalItems) / 10) + ((_legend + _shinyLeg + _shadowLeg) / 10);
    let _res2_adj = _res2_raw > 11 ? _res2_raw * 0.898 : _res2_raw;

    // _ratio
    let _ratio = 0;
    if (_shiny === 0) {
        _ratio = _legend > 0 ? 1 : 0;
    } else {
        _ratio = _legend / _shiny;
    }

    // Tính thêm _megaBonus và _mythicalBonusExt từ extension.txt
    let _megaBonus = 0;
    let megaStr = parsedData ? parsedData["Quantity Mega Energy"] : undefined;
    if (megaStr !== undefined) {
        let megaEnergyCount = 0;
        if (/^\d+$/.test(megaStr.trim())) {
            megaEnergyCount = parseInt(megaStr.trim(), 10);
        } else {
            let matches = megaStr.match(/\(/g);
            megaEnergyCount = matches ? matches.length : 0;
        }
        
        if (megaEnergyCount === 0) _megaBonus = -0.4;
        else if (megaEnergyCount >= 30) _megaBonus = 2.5;
        else if (megaEnergyCount >= 24) _megaBonus = 2.0;
        else if (megaEnergyCount >= 18) _megaBonus = 1.2;
        else if (megaEnergyCount >= 12) _megaBonus = 0.3;
        else if (megaEnergyCount >= 6) _megaBonus = 0.1;
    }

    let _mythicalBonusExt = 0;
    let mythicalStr = parsedData ? parsedData["Quantity Mythical"] : undefined;
    if (mythicalStr !== undefined) {
        let mythicalCount = parseInt(mythicalStr, 10) || 0;
        if (mythicalCount >= 50) _mythicalBonusExt = 1.0;
        else if (mythicalCount >= 25) _mythicalBonusExt = 0.5;
        else if (mythicalCount >= 20) _mythicalBonusExt = 0.4;
        else if (mythicalCount >= 15) _mythicalBonusExt = 0.3;
        else if (mythicalCount >= 10) _mythicalBonusExt = 0.2;
        else if (mythicalCount >= 5) _mythicalBonusExt = 0.1;
    }

    // Final result based on _ratio and IF logic
    let finalValue = 0;
    if (_ratio >= 0.5) {
        finalValue = _res1;
    } else {
        finalValue = _res2_adj > _res1 ? _res1 : _res2_adj;
    }

    finalValue += _megaBonus + _mythicalBonusExt;

    // ROUND(..., 1)
    let rounded = Math.round(finalValue * 10) / 10;
    return Number(Math.max(0, rounded).toFixed(2)).toString();
  }

  // ==========================================
  // 4. LUỒNG TỰ ĐỘNG CHUYỂN TRANG
  // ==========================================
  async function executeNavigationFlow() {
    const newOfferBtn = document.querySelector(
      'a[data-testid="order-page-create-new-offer-button-Nax2"]',
    );
    if (newOfferBtn) {
      newOfferBtn.click();
      await delay(500);
    }
    const accountCategory = await waitForElement(
      'a[href="/sell/offer/Account"]',
    );
    if (accountCategory) {
      accountCategory.click();
      await delay(500);
    }
    const combobox = await waitForElement(
      'eld-dropdown[formcontrolname="gameId"] div[role="combobox"]',
    );
    if (combobox) {
      combobox.click();
      await delay(500);
      const searchInput = document.querySelector("input.search-input");
      if (searchInput) {
        searchInput.value = "Pokemon Go";
        searchInput.dispatchEvent(new Event("input", { bubbles: true }));
        await delay(500);
      }
      const options = Array.from(
        document.querySelectorAll("div.dropdown-option"),
      );
      const pogoOption = options.find((opt) =>
        opt.textContent.trim().includes("Pokemon Go"),
      );
      if (pogoOption) {
        pogoOption.click();
        await delay(800);
      }
    }
    const nextBtn = await waitForElement(
      "div.next-button a.button__primary:not(.button__disabled)",
    );
    if (nextBtn) {
      nextBtn.click();
    }
    const formReady = await waitForElement(
      'textarea[data-testid="offer-edit-page-description-textarea-6ZVk"]',
      10000,
    );
    return !!formReady;
  }

  // ==========================================
  // 5. LOGIC ĐIỀN FORM VÀ UI NỔI
  // ==========================================
  // --- HỖ TRỢ ĐIỀN INPUT NATIVE VÀ CHUẨN HÓA ---
  function setNativeValue(element, value) {
    const valueSetter = Object.getOwnPropertyDescriptor(element, "value")?.set;
    const prototype = Object.getPrototypeOf(element);
    const prototypeValueSetter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;

    if (prototypeValueSetter && valueSetter !== prototypeValueSetter) {
      prototypeValueSetter.call(element, value);
    } else if (valueSetter) {
      valueSetter.call(element, value);
    } else {
      element.value = value;
    }
  }

  // Chuẩn hóa chuỗi (bỏ dấu tiếng Việt/accent và đưa về chữ thường)
  const normalizeText = (str) =>
    (str || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

  // So khớp tên nhãn hỗ trợ số ít/số nhiều và không phân biệt hoa thường/dấu
  function isNameMatch(text1, text2) {
    const n1 = normalizeText(text1).replace(/:$/, "").trim();
    const n2 = normalizeText(text2).replace(/:$/, "").trim();
    if (n1 === n2) return true;
    // Bỏ đuôi 's' để so khớp PokeCoins vs PokeCoin, Pokemons vs Pokemon
    const s1 = n1.replace(/s$/, "");
    const s2 = n2.replace(/s$/, "");
    return s1 === s2;
  }

  async function selectEldoradoDropdown(labelName, targetValue) {
    if (!targetValue) return;

    const allSpans = Array.from(document.querySelectorAll("span"));

    let matchedCombobox = null;
    let matchedSearchInput = null;

    // 1. Duyệt qua tất cả các span có text khớp với labelName
    for (const span of allSpans) {
      if (isNameMatch(span.textContent, labelName)) {
        // Tìm container chứa trường này: .relative (cho attributes) hoặc eld-original-email-dropdown
        const container = span.closest(".relative, eld-original-email-dropdown, eld-offer-attributes-form > div");
        if (!container) continue;

        // Chỉ chấp nhận container nào THỰC SỰ chứa eld-select-attribute-input hoặc eld-dropdown
        // Tránh nhầm với ô numeric input có cùng tên nhãn (ví dụ PokeCoins có ô số đứng TRƯỚC ô dropdown)
        const selectContainer = container.querySelector("eld-select-attribute-input, eld-dropdown");
        if (!selectContainer) continue;

        const combobox = selectContainer.querySelector('div[role="combobox"]');
        if (combobox) {
          matchedCombobox = combobox;
          matchedSearchInput = selectContainer.querySelector("input.search-input");
          break;
        }
      }
    }

    // 2. Fallback: tìm dropdown theo placeholder bên trong trigger
    if (!matchedCombobox) {
      const allDropdowns = Array.from(document.querySelectorAll("eld-dropdown"));
      for (const dd of allDropdowns) {
        const placeholderSpan = dd.querySelector(".text-input-text-placeholder");
        if (placeholderSpan && isNameMatch(placeholderSpan.textContent, labelName)) {
          matchedCombobox = dd.querySelector('div[role="combobox"]');
          matchedSearchInput = dd.querySelector("input.search-input");
          break;
        }
      }
    }

    if (matchedCombobox) {
      matchedCombobox.click();

      // Đợi danh sách options xuất hiện (tối đa 1.5s)
      const eldDropdown = matchedCombobox.closest("eld-dropdown");
      let options = [];
      for (let attempt = 0; attempt < 10; attempt++) {
        await delay(150);
        options = eldDropdown
          ? Array.from(eldDropdown.querySelectorAll(".dropdown-option, [role='option']"))
          : [];
        if (options.length === 0) {
          options = Array.from(
            document.querySelectorAll(".options-list .dropdown-option, div.dropdown-option, div[role='option']")
          );
        }
        if (options.length > 0) break;
      }

      const normTarget = normalizeText(targetValue);

      // 1. Thử tìm option khớp chính xác
      let matchedOption = options.find((opt) => {
        const text = normalizeText(opt.textContent);
        return text === normTarget;
      });

      // 2. Thử tìm option chứa targetValue
      if (!matchedOption) {
        matchedOption = options.find((opt) => {
          const text = normalizeText(opt.textContent);
          return text.includes(normTarget) || normTarget.includes(text);
        });
      }

      if (matchedOption) {
        (matchedOption.querySelector("span") || matchedOption).click();
        console.log(`Đã chọn dropdown [${labelName}]: ${targetValue}`);
        await delay(300);
      } else if (matchedSearchInput) {
        // Fallback dùng search input nếu danh sách dài
        matchedSearchInput.focus();
        setNativeValue(matchedSearchInput, targetValue);
        matchedSearchInput.dispatchEvent(new Event("input", { bubbles: true }));
        await delay(300);

        const refreshedOptions = eldDropdown
          ? Array.from(eldDropdown.querySelectorAll(".dropdown-option, [role='option']"))
          : Array.from(document.querySelectorAll(".options-list .dropdown-option, div.dropdown-option"));

        const secondMatch = refreshedOptions.find((opt) => {
          const text = normalizeText(opt.textContent);
          return text === normTarget || text.includes(normTarget) || normTarget.includes(text);
        });

        if (secondMatch) {
          (secondMatch.querySelector("span") || secondMatch).click();
          console.log(`Đã chọn dropdown (sau khi search) [${labelName}]: ${targetValue}`);
        } else {
          console.warn(`Không tìm thấy option [${targetValue}] trong dropdown [${labelName}]`);
          matchedCombobox.click(); // đóng lại dropdown
        }
        await delay(300);
      } else {
        console.warn(`Không tìm thấy option [${targetValue}] trong dropdown [${labelName}]`);
        matchedCombobox.click();
        await delay(300);
      }
    } else {
      console.warn(`Không tìm thấy combobox cho dropdown: ${labelName}`);
    }
  }

  async function autoCheckTerms() {
    const termsCheckboxes = ["Terms of Service", "Seller Rules"];
    for (const label of termsCheckboxes) {
      const checkbox = document.querySelector(`input[aria-label="${label}"]`);
      if (checkbox && !checkbox.checked) {
        checkbox.click();
        await delay(200);
      }
    }
  }

  // --- HÀM TỰ ĐỘNG UPLOAD ẢNH QUA LOCAL SERVER ---
  async function autoUploadImages(username) {
    const dataTransfer = new DataTransfer();

    // 1. Thêm 4 ảnh cơ bản
    const filenames = [
      "combined_image2.png",
      "combined_image3.png",
      "combined_image4.png",
      "combined_image6.png"
    ];

    // 2. Logic kiểm tra ảnh số 5 hoặc ảnh gốc
    let img5Url = `http://localhost:8080/${encodeURIComponent(username)}/combined_image5.png`;
    try {
      let res5 = await fetch(img5Url);
      if (res5.ok) {
        filenames.push("combined_image5.png");
      } else {
        filenames.push("combined_image.png");
      }
    } catch (e) {
      filenames.push("combined_image.png");
    }

    for (const name of filenames) {
      const url = `http://localhost:8080/${encodeURIComponent(username)}/${name}`;
      try {
        const response = await fetch(url);
        if (response.ok) {
          const blob = await response.blob();
          const file = new File([blob], name, { type: blob.type || "image/png" });
          dataTransfer.items.add(file);
        } else {
          console.warn("Không tìm thấy ảnh:", url);
        }
      } catch (e) {
        console.error("Lỗi khi tải ảnh:", name, e);
      }
    }

    if (dataTransfer.files.length > 0) {
      // Cố gắng tìm input file (trực tiếp hoặc thông qua fallback nếu có đổi selector)
      let fileInput = document.querySelector('input[type="file"][accept*="image"]');
      if (!fileInput) {
        fileInput = document.querySelector('input[type="file"]');
      }

      if (fileInput) {
        fileInput.files = dataTransfer.files;
        fileInput.dispatchEvent(new Event('change', { bubbles: true }));
        console.log("Đã tự động upload ảnh thành công!");
      } else {
        console.error("Không tìm thấy thẻ input type=file để upload ảnh.");
      }
    } else {
      console.warn("Không có ảnh nào được tải về từ localhost. Hãy kiểm tra lại server.");
    }
  }

  // Điền ô numeric input trong form attributes
  async function fillEldoradoNumericInput(attributeName, targetValue) {
    if (targetValue === undefined || targetValue === null || targetValue === "") return;

    let input = null;

    // 1. Cố gắng tìm bằng placeholder chính xác
    input = document.querySelector(`input[placeholder="Enter amount of ${attributeName}"]`);

    // 2. Tìm theo nhãn (span) nằm trong eld-offer-attributes-form
    if (!input) {
      const allSpans = Array.from(document.querySelectorAll("eld-offer-attributes-form span"));
      for (const span of allSpans) {
        if (isNameMatch(span.textContent, attributeName)) {
          let parent = span.parentElement;
          for (let i = 0; i < 6; i++) {
            if (!parent) break;
            const numInput = parent.querySelector("eld-numeric-attribute-input input, eld-numeric-input input");
            if (numInput) {
              input = numInput;
              break;
            }
            parent = parent.parentElement;
          }
          if (input) break;
        }
      }
    }

    // 3. Fallback: tìm trong các input của eld-numeric-attribute-input có placeholder chứa attributeName
    if (!input) {
      const allNumInputs = Array.from(
        document.querySelectorAll("eld-offer-attributes-form eld-numeric-attribute-input input, eld-numeric-input input")
      );
      input = allNumInputs.find((inp) => {
        const ph = (inp.getAttribute("placeholder") || "").replace("Enter amount of", "").trim();
        return isNameMatch(ph, attributeName);
      });
    }

    if (input) {
      input.focus();
      setNativeValue(input, targetValue.toString());
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      input.dispatchEvent(new Event("blur", { bubbles: true }));
      await delay(200);
      console.log(`Đã điền numeric input [${attributeName}]: ${targetValue}`);
    } else {
      console.warn(`Không tìm thấy numeric input cho: ${attributeName}`);
    }
  }

  // Định dạng Stardust theo đơn vị M (ví dụ: 9M Stardust -> 9)
  function formatStardustMillion(rawAmount, title) {
    if (title) {
      let m = title.match(/(\d+(?:\.\d+)?)\s*M\s*stardust/i);
      if (m) return m[1];
    }
    let amt = parseInt(rawAmount, 10) || 0;
    let val = amt / 1000000;
    if (val >= 1) {
      return Math.floor(val).toString();
    }
    return Number(val.toFixed(2)).toString();
  }

  // Định dạng theo đơn vị K (ví dụ: 1000 -> 1, 80 -> 0.08)
  function formatKValue(rawAmount) {
    let amt = parseInt(rawAmount, 10) || 0;
    let val = amt / 1000;
    return Number(val.toFixed(2)).toString();
  }

  async function runAutoFillForm() {
    const rawData = parsed.data;

    // 1. Dropdowns Optional (chỉ chọn nếu fillOptionalDropdowns = true)
    if (config && config.fillOptionalDropdowns !== false) {
      await selectEldoradoDropdown("Level", mapLevel(rawData["Level"]));
      await selectEldoradoDropdown("Items", mapItems(rawData["Max Bag Items"] || rawData["Bag Items"]));
      await selectEldoradoDropdown(
        "Legendary Pokemons",
        mapLegendaryPokemons(rawData["Quantity Legend Pokemon"]),
      );
      await selectEldoradoDropdown(
        "Shiny Pokemons",
        mapShinyPokemons(rawData["Quantity Shiny"]),
      );
      await selectEldoradoDropdown(
        "Mythical Pokémons",
        mapMythicalPokemons(rawData["Quantity Mythical"]),
      );
      await selectEldoradoDropdown("Stardust", mapStardust(rawData["Stardust"]));
      await selectEldoradoDropdown(
        "Hundo Pokemons",
        mapHundoPokemons(rawData["Quantity IV 100% Pokemon"]),
      );
      await selectEldoradoDropdown(
        "PokeCoins",
        mapPokeCoins(rawData["Pokecoin"] || rawData["PokeCoins"]),
      );
    }

    // 2. Dropdowns Bắt buộc (không có ô numeric tương ứng)
    await selectEldoradoDropdown("Team", mapTeam(rawData["Team"]));
    await selectEldoradoDropdown("Original email", mapOriginalEmail());

    // 3. Numeric Inputs Bắt buộc trong Offer Details
    const levelVal = parseInt(rawData["Level"], 10) || 0;
    await fillEldoradoNumericInput("Level", levelVal);

    const hundoVal = parseInt(rawData["Quantity IV 100% Pokemon"], 10) || 0;
    await fillEldoradoNumericInput("Hundo Pokemons", hundoVal);

    const legendVal = parseInt(rawData["Quantity Legend Pokemon"], 10) || 0;
    await fillEldoradoNumericInput("Legendary Pokemons", legendVal);

    const shinyVal = parseInt(rawData["Quantity Shiny"], 10) || 0;
    await fillEldoradoNumericInput("Shiny Pokemons", shinyVal);

    const mythicalVal = parseInt(rawData["Quantity Mythical"], 10) || 0;
    await fillEldoradoNumericInput("Mythical Pokemons", mythicalVal);

    // Items (đơn vị K: vd 1000 items -> 1)
    const itemsVal = formatKValue(rawData["Max Bag Items"] || rawData["Bag Items"]);
    await fillEldoradoNumericInput("Items", itemsVal);

    // PokeCoins (đơn vị K: vd 80 -> 0.08)
    const coinsVal = formatKValue(rawData["Pokecoin"] || rawData["PokeCoins"]);
    await fillEldoradoNumericInput("PokeCoins", coinsVal);

    // Stardust (đơn vị M: vd 9M -> 9)
    const stardustVal = formatStardustMillion(rawData["Stardust"], parsed.title);
    await fillEldoradoNumericInput("Stardust", stardustVal);

    // Title
    const titleTextarea = document.querySelector('eld-textarea[aria-label="Offer title"] textarea');
    if (titleTextarea) {
      let finalTitle = parsed.title;
      if (currentSheetId) {
        finalTitle = `#${currentSheetId} ${parsed.title}`;
      }
      titleTextarea.value = finalTitle;
      titleTextarea.dispatchEvent(new Event("input", { bubbles: true }));
      titleTextarea.dispatchEvent(new Event("change", { bubbles: true }));
    }

    // Description
    const descTextarea = document.querySelector(
      'textarea[data-testid="offer-edit-page-description-textarea-6ZVk"]',
    );
    if (descTextarea) {
      descTextarea.value = parsed.bodyRawText;
      descTextarea.dispatchEvent(new Event("input", { bubbles: true }));
      descTextarea.dispatchEvent(new Event("change", { bubbles: true }));
    }

    // Account Details
    const loginInput = document.querySelector('eld-input[formcontrolname="accountLogin"] input');
    if (loginInput) {
      loginInput.value = parsed.username;
      loginInput.dispatchEvent(new Event("input", { bubbles: true }));
      loginInput.dispatchEvent(new Event("change", { bubbles: true }));
    }

    const passwordInput = document.querySelector('eld-input[formcontrolname="accountPassword"] input');
    if (passwordInput) {
      passwordInput.value = "Teamtoi273@";
      passwordInput.dispatchEvent(new Event("input", { bubbles: true }));
      passwordInput.dispatchEvent(new Event("change", { bubbles: true }));
    }

    const additionalInfoTextarea = document.querySelector('eld-textarea[formcontrolname="additionalInfo"] textarea');
    if (additionalInfoTextarea) {
      const additionalInfoString = `👋 Thanks for your purchase! For a successful and safe login, view the easy-to-follow guide flowchart here:\n🔗 photos.app.goo.gl/BC7qgPHydwH5Cint7`;
      additionalInfoTextarea.value = additionalInfoString;
      additionalInfoTextarea.dispatchEvent(new Event("input", { bubbles: true }));
      additionalInfoTextarea.dispatchEvent(new Event("change", { bubbles: true }));
    }

    // Price
    const priceInput = document.querySelector(
      'input[placeholder="Price"][aria-label="Numeric input field"]',
    );
    if (priceInput) {
      const calculatedPrice = calculatePrice(parsed.title, parsed.data);
      priceInput.value = calculatedPrice;
      priceInput.dispatchEvent(new Event("input", { bubbles: true }));
      priceInput.dispatchEvent(new Event("change", { bubbles: true }));
    }

    await autoCheckTerms();

    // Tự động tải ảnh từ Local Server và upload
    await autoUploadImages(parsed.username);
  }

  // ==========================================
  // CHẠY CHƯƠNG TRÌNH
  // ==========================================
  (async () => {
    for (let i = 0; i < accountsInput.length; i++) {
      const account = accountsInput[i];
      const usernameInput = account.username;
      currentSheetId = account.sheetId;

      console.log(`Đang xử lý account ${i + 1}/${accountsInput.length}: ${usernameInput}`);

      // 1. Tải file extension.txt từ local server
      const url = `http://localhost:8080/${encodeURIComponent(usernameInput)}/extension.txt`;
      let rawText = "";
      try {
        const res = await fetch(url);
        if (!res.ok) {
          console.error("Lỗi: Không tìm thấy file extension.txt cho username " + usernameInput);
          continue;
        }
        rawText = await res.text();
      } catch (e) {
        console.error("Lỗi kết nối tới local server (8080): " + e.message);
        alert("Lỗi kết nối tới local server (8080): " + e.message);
        break; // Dừng lại nếu server chết
      }

      parsed = parseData(rawText);
      if (!parsed) continue;

      const isSuccess = await executeNavigationFlow();
      if (isSuccess) {
        await delay(500);
        await runAutoFillForm();

        // Chờ hình ảnh upload xong
        console.log(`Đang chờ ${config.delayImageUploadMs / 1000}s để hình ảnh được upload lên server Eldorado...`);
        await delay(config.delayImageUploadMs);

        // Nhấn nút Place offer
        let placeOfferBtn = await waitForElement('button[aria-label="Place offer"]', 5000);
        if (!placeOfferBtn) {
          placeOfferBtn = Array.from(document.querySelectorAll('button')).find(btn => btn.textContent.trim() === 'Place offer');
        }
        if (placeOfferBtn) {
          placeOfferBtn.click();
          console.log("Đã click Place offer cho", usernameInput);

          // Chờ website xử lý xong và tự động đưa về màn hình Danh sách offer
          let isSuccessReturn = false;
          let waitTime = config.waitSuccessTimeoutMs;
          let interval = 1000;
          let elapsed = 0;

          while (elapsed < waitTime) {
            await delay(interval);
            elapsed += interval;

            // Dấu hiệu nhận biết trang Danh sách offer là sự xuất hiện lại của nút Create new offer
            const newOfferBtn = document.querySelector('a[data-testid="order-page-create-new-offer-button-Nax2"]');
            if (newOfferBtn) {
              isSuccessReturn = true;
              break;
            }
          }

          if (isSuccessReturn) {
            console.log("Xử lý thành công offer cho", usernameInput);
          } else {
            alert(`LỖI: Xảy ra lỗi hoặc quá thời gian xử lý khi up tài khoản: ${usernameInput}.\nTiến trình Auto đã được dừng lại để bạn kiểm tra!`);
            break; // Dừng toàn bộ tiến trình
          }
        } else {
          console.error("Không tìm thấy nút Place offer cho", usernameInput);
          alert(`LỖI: Không tìm thấy nút Place offer ở tài khoản: ${usernameInput}.\nTiến trình Auto đã được dừng lại!`);
          break;
        }

        // Delay trước khi xử lý acc tiếp theo để tránh bot
        console.log(`Đang delay ${config.delayBetweenAccountsMs / 1000} giây...`);
        await delay(config.delayBetweenAccountsMs);
      }
    }
    console.log("ĐÃ XỬ LÝ XONG TẤT CẢ ACCOUNTS!");
    alert("Đã hoàn thành chạy auto cho tất cả accounts!");
  })();
}
