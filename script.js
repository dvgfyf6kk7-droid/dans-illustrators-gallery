document.addEventListener("DOMContentLoaded", () => {

  /* =====================================
     1. 展覽分類資料
  ===================================== */

  const createImageList = (prefix, count) => {
    return Array.from(
      { length: count },
      (_, index) => `${prefix}-${String(index + 1).padStart(2, "0")}.jpg`
    );
  };

  const categories = {
    "happy-egg": {
      title: "HAPPY EGG SERIES",
      subtitle: "A little world of unexpected happiness.",
      images: createImageList("happy-egg", 8),
      feelings: [
        "莫名其妙的快樂",
        "今天想耍廢",
        "好想放假",
        "幸福到冒泡",
        "不想長大",
        "充滿電了"
      ]
    },

    "whimsical": {
      title: "WHIMSICAL",
      subtitle: "Little moments, little memories.",
      images: createImageList("whimsical", 8),
      feelings: [
        "今天也算努力了",
        "小小的幸福",
        "想念某個午後",
        "好久沒這麼開心",
        "平凡但很喜歡",
        "有點懷念以前"
      ]
    },

    "dark-whispers": {
      title: "DARK WHISPERS",
      subtitle: "The feelings we keep to ourselves.",
      images: createImageList("dark-whispers", 15),
      feelings: [
        "說不出口的失落",
        "想逃離一下",
        "被世界遺忘",
        "深夜的清醒",
        "有點不甘心",
        "不知道在難過什麼"
      ]
    },

    "quirky-lines": {
      title: "QUIRKY LINES",
      subtitle: "A collection of complicated little feelings.",
      images: createImageList("quirky-lines", 6),
      feelings: [
        "腦袋打結",
        "情緒過載",
        "又期待又怕受傷害",
        "想很多但沒結論",
        "有點不知所措",
        "一半期待一半逃避"
      ]
    }
  };


  /* =====================================
     2. 基本設定
  ===================================== */

  const imagePath = "images/";

  const API_URL =
    "https://script.google.com/macros/s/AKfycbx-yImBM2yh1_Lx1aP76I7Bydfv-dqT6bXZjAq0_QQI9wZuwc1kAjD3TyGDKq3i88LIKg/exec";

  let currentCategory = "happy-egg";
  let currentArtworkIndex = 0;
  let selectedFeeling = "";
  let isMoving = false;

  let cloudNotes = [];
  let isLoadingNotes = false;
  let isPostingNote = false;

  const virtualGallery = document.getElementById("virtualGallery");
  const galleryScene = document.getElementById("galleryScene");

  const roomTitle = document.getElementById("roomTitle");
  const roomSubtitle = document.getElementById("roomSubtitle");
  const roomNumber = document.getElementById("roomNumber");

  const artworkImage = document.getElementById("artworkImage");
  const artworkFrame = document.getElementById("artworkFrame");
  const sceneCounter = document.getElementById("sceneCounter");

  const previousButton = document.getElementById("previousArtwork");
  const nextButton = document.getElementById("nextArtwork");
  const comingSoonHint = document.getElementById("comingSoonHint");
  const artworkHint = document.getElementById("artworkHint");

  const moodList = document.getElementById("moodList");
  const customFeeling = document.getElementById("customFeeling");
  const stickyNotes = document.getElementById("stickyNotes");
  const noteCount = document.getElementById("noteCount");

  const artworkModal = document.getElementById("artworkModal");
  const modalImage = document.getElementById("modalArtworkImage");

  const visitorStorageKey = "dansGalleryVisitorId";

  const defaultArtworkHint = "Take your time. Look around.";

  const finalArtworkHint =
    "You've reached the end of this collection. More artworks are coming soon!";


  /* =====================================
     3. GA4 事件追蹤
  ===================================== */

  function trackGA4Event(eventName, params = {}) {
    if (typeof window.gtag === "function") {
      window.gtag("event", eventName, params);
    }
  }


  /* =====================================
     4. 產生唯一 ID
  ===================================== */

  function createId() {
    if (window.crypto && window.crypto.randomUUID) {
      return window.crypto.randomUUID();
    }

    return "id-" + Date.now() + "-" +
      Math.random().toString(36).slice(2);
  }


  /* =====================================
     5. 取得訪客識別碼
  ===================================== */

  function getVisitorId() {
    try {
      let visitorId = localStorage.getItem(visitorStorageKey);

      if (!visitorId) {
        visitorId = createId();

        localStorage.setItem(
          visitorStorageKey,
          visitorId
        );
      }

      return visitorId;

    } catch (error) {
      console.error("無法讀取訪客識別碼：", error);
      return "temporary-" + createId();
    }
  }

  const currentVisitorId = getVisitorId();


  /* =====================================
     6. Google Apps Script JSONP 讀取
  ===================================== */

  function loadCloudNotes() {
    if (isLoadingNotes) return Promise.resolve(false);

    isLoadingNotes = true;

    return new Promise(resolve => {
      const callbackName =
        "dansGalleryCallback_" + createId().replace(/-/g, "");

      const script = document.createElement("script");

      const timeout = setTimeout(() => {
        cleanup();
        isLoadingNotes = false;
        console.error("讀取雲端留言逾時");
        resolve(false);
      }, 15000);

      function cleanup() {
        clearTimeout(timeout);
        script.remove();

        try {
          delete window[callbackName];
        } catch (error) {
          window[callbackName] = undefined;
        }
      }

      window[callbackName] = data => {
        cleanup();
        isLoadingNotes = false;

        if (data && data.success && Array.isArray(data.notes)) {
          cloudNotes = data.notes;
          renderNotes();
          resolve(true);
        } else {
          console.error("雲端留言讀取失敗：", data);
          resolve(false);
        }
      };

      const params = new URLSearchParams({
        action: "list",
        token: currentVisitorId,
        callback: callbackName
      });

      script.src = API_URL + "?" + params.toString();

      script.onerror = () => {
        cleanup();
        isLoadingNotes = false;
        console.error("無法連接 Google Apps Script");
        resolve(false);
      };

      document.head.appendChild(script);
    });
  }


  /* =====================================
     7. Google Apps Script 寫入
  ===================================== */

  async function sendCloudAction(data) {
    try {
      await fetch(API_URL, {
        method: "POST",
        mode: "no-cors",
        headers: {
          "Content-Type": "text/plain;charset=utf-8"
        },
        body: JSON.stringify({
          ...data,
          token: currentVisitorId
        })
      });

      await new Promise(resolve => setTimeout(resolve, 1500));

      return true;

    } catch (error) {
      console.error("雲端請求失敗：", error);
      return false;
    }
  }


  /* =====================================
     8. 首頁 HERO 輪播
  ===================================== */

  const heroSlides = document.querySelectorAll(".hero-slide");

  if (heroSlides.length > 1) {
    let slideIndex = 0;

    setInterval(() => {
      heroSlides[slideIndex].classList.remove("active");

      slideIndex = (slideIndex + 1) % heroSlides.length;

      heroSlides[slideIndex].classList.add("active");
    }, 5000);
  }


  /* =====================================
     9. 手機版導覽選單
  ===================================== */

  const menuToggle = document.getElementById("menuToggle");
  const navLinks = document.getElementById("navLinks");

  if (menuToggle && navLinks) {
    menuToggle.addEventListener("click", () => {
      navLinks.classList.toggle("show");
    });

    navLinks.querySelectorAll("a").forEach(link => {
      link.addEventListener("click", () => {
        navLinks.classList.remove("show");
      });
    });
  }


  /* =====================================
     10. 首頁導覽列平滑跳轉
  ===================================== */

  document.querySelectorAll('a[href^="#"]').forEach(link => {
    link.addEventListener("click", event => {
      const targetId = link.getAttribute("href");
      const target = document.querySelector(targetId);

      if (target) {
        event.preventDefault();

        target.scrollIntoView({
          behavior: "smooth",
          block: "start"
        });
      }
    });
  });


  /* =====================================
     11. 進入畫廊
  ===================================== */

  function enterGallery(categoryName = "happy-egg") {
    if (!categories[categoryName]) {
      categoryName = "happy-egg";
    }

    currentCategory = categoryName;
    currentArtworkIndex = 0;
    selectedFeeling = "";
    isMoving = false;

    if (!virtualGallery) return;

    virtualGallery.hidden = false;
    document.body.classList.add("gallery-open");

    if (navLinks) {
      navLinks.classList.remove("show");
    }

    updateCategory();

    virtualGallery.scrollTo({
      top: 0,
      behavior: "auto"
    });
  }


  /* =====================================
     12. 從首頁進入指定分類
  ===================================== */

  document.querySelectorAll(".enter-category").forEach(button => {
    button.addEventListener("click", () => {
      enterGallery(button.dataset.category);
    });
  });


  /* =====================================
     13. 從 GALLERY INTRO 進入畫廊
  ===================================== */

  const startGalleryButton = document.getElementById("startGallery");

  if (startGalleryButton) {
    startGalleryButton.addEventListener("click", () => {
      enterGallery("happy-egg");
    });
  }


  /* =====================================
     14. 離開畫廊，回到首頁
  ===================================== */

  function exitGallery() {
    if (!virtualGallery) return;

    virtualGallery.hidden = true;
    document.body.classList.remove("gallery-open");

    closeArtwork();

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  }

  const exitButtons = [
    document.getElementById("exitGallery"),
    document.getElementById("exitGalleryBottom")
  ];

  exitButtons.forEach(button => {
    if (button) {
      button.addEventListener("click", exitGallery);
    }
  });


  /* =====================================
     15. 更新展區資訊
  ===================================== */

  function updateCategory() {
    const category = categories[currentCategory];

    if (!category) return;

    const categoryNames = Object.keys(categories);
    const categoryIndex = categoryNames.indexOf(currentCategory);

    if (roomTitle) {
      roomTitle.textContent = category.title;
    }

    if (roomSubtitle) {
      roomSubtitle.textContent = category.subtitle;
    }

    if (roomNumber) {
      roomNumber.textContent = String(categoryIndex + 1).padStart(2, "0");
    }

    document.querySelectorAll(".room-tab").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.category === currentCategory
      );
    });

    updateArtwork();
    renderMoodOptions();
    renderNotes();
    loadCloudNotes();
  }


  /* =====================================
     16. 四個展區切換
  ===================================== */

  document.querySelectorAll(".room-tab").forEach(button => {
    button.addEventListener("click", () => {
      if (isMoving) return;

      const categoryName = button.dataset.category;

      if (!categories[categoryName]) return;
      if (categoryName === currentCategory) return;

      currentCategory = categoryName;
      currentArtworkIndex = 0;
      selectedFeeling = "";

      updateCategory();

      const galleryRoom = document.getElementById("galleryRoom");

      if (galleryRoom) {
        galleryRoom.scrollIntoView({
          behavior: "smooth",
          block: "start"
        });
      }
    });
  });


  /* =====================================
     17. 更新作品圖片與張數
  ===================================== */

  function updateArtwork(updateImage = true) {
    const category = categories[currentCategory];

    if (!category || !artworkImage) return;

    const imageName = category.images[currentArtworkIndex];

    if (updateImage) {
      artworkImage.src = imagePath + imageName;
    }

    artworkImage.alt =
      category.title + " artwork " + (currentArtworkIndex + 1);

    const counterText =
      `${String(currentArtworkIndex + 1).padStart(2, "0")} / ${String(category.images.length).padStart(2, "0")}`;

    if (sceneCounter) {
      sceneCounter.textContent = counterText;
    }

    const isLastArtwork =
      currentArtworkIndex === category.images.length - 1;

    if (comingSoonHint) {
      comingSoonHint.hidden = !isLastArtwork;
    }

    if (artworkHint) {
      artworkHint.textContent = isLastArtwork
        ? finalArtworkHint
        : defaultArtworkHint;
    }

    if (previousButton) {
      previousButton.disabled = currentArtworkIndex === 0;
    }

    if (nextButton) {
      nextButton.disabled = false;
    }
  }


  /* =====================================
     18. 作品溶解轉場
  ===================================== */

  function moveGallery(direction) {
    if (isMoving || !artworkImage || !artworkFrame) return;

    const category = categories[currentCategory];

    if (!category) return;

    if (direction === "prev" && currentArtworkIndex === 0) {
      return;
    }

    if (
      direction === "next" &&
      currentArtworkIndex === category.images.length - 1
    ) {
      if (comingSoonHint) {
        comingSoonHint.hidden = false;
        comingSoonHint.classList.remove("hint-replay");
        void comingSoonHint.offsetWidth;
        comingSoonHint.classList.add("hint-replay");
      }

      if (artworkHint) {
        artworkHint.textContent = finalArtworkHint;
      }

      return;
    }

    isMoving = true;

    if (previousButton) previousButton.disabled = true;
    if (nextButton) nextButton.disabled = true;

    const nextIndex =
      direction === "next"
        ? currentArtworkIndex + 1
        : currentArtworkIndex - 1;

    const nextImageSrc = imagePath + category.images[nextIndex];

    const preloadImage = new Image();

    preloadImage.onload = () => {
      const previousImage = artworkImage.cloneNode(true);

      previousImage.classList.add("artwork-previous-image");
      previousImage.removeAttribute("id");

      artworkFrame.appendChild(previousImage);

      currentArtworkIndex = nextIndex;
      artworkImage.src = nextImageSrc;
      artworkImage.style.opacity = "0";

      updateArtwork(false);

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          artworkImage.style.opacity = "1";
          previousImage.style.opacity = "0";
        });
      });

      setTimeout(() => {
        previousImage.remove();
        artworkImage.style.opacity = "";

        isMoving = false;

        if (previousButton) {
          previousButton.disabled = currentArtworkIndex === 0;
        }

        if (nextButton) {
          nextButton.disabled = false;
        }
      }, 1450);
    };

    preloadImage.onerror = () => {
      currentArtworkIndex = nextIndex;
      updateArtwork();

      isMoving = false;

      if (previousButton) {
        previousButton.disabled = currentArtworkIndex === 0;
      }

      if (nextButton) {
        nextButton.disabled = false;
      }
    };

    preloadImage.src = nextImageSrc;
  }


  /* =====================================
     19. 上一幅作品
  ===================================== */

  if (previousButton) {
    previousButton.addEventListener("click", () => {
      moveGallery("prev");
    });
  }


  /* =====================================
     20. 下一幅作品
  ===================================== */

  if (nextButton) {
    nextButton.addEventListener("click", () => {
      moveGallery("next");
    });
  }


  /* =====================================
     21. 點擊作品放大
  ===================================== */

  function openArtwork() {
    if (
      !artworkModal ||
      !modalImage ||
      !artworkImage ||
      isMoving
    ) {
      return;
    }

    modalImage.src = artworkImage.src;
    artworkModal.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeArtwork() {
    if (!artworkModal) return;

    artworkModal.hidden = true;
    document.body.style.overflow = "";
  }

  if (artworkFrame) {
    artworkFrame.addEventListener("click", openArtwork);
  }

  const closeModalButton = document.getElementById("closeArtwork");

  if (closeModalButton) {
    closeModalButton.addEventListener("click", closeArtwork);
  }

  if (artworkModal) {
    artworkModal.addEventListener("click", event => {
      if (event.target === artworkModal) {
        closeArtwork();
      }
    });
  }

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      closeArtwork();
    }
  });


  /* =====================================
     22. 前往 Feeling Board
  ===================================== */

  const goToFeelingBoard = document.getElementById("goToFeelingBoard");

  if (goToFeelingBoard) {
    goToFeelingBoard.addEventListener("click", () => {

      // GA4：記錄訪客進入心情留言區
      trackGA4Event("view_feeling_board", {
        category: currentCategory
      });

      const feelingTransition =
        document.getElementById("feelingTransition");

      if (feelingTransition) {
        feelingTransition.scrollIntoView({
          behavior: "smooth",
          block: "center"
        });
      }
    });
  }


  /* =====================================
     23. 顯示心情選項
  ===================================== */

  function renderMoodOptions() {
    if (!moodList) return;

    const category = categories[currentCategory];

    if (!category) return;

    moodList.innerHTML = "";

    category.feelings.forEach(feeling => {
      const button = document.createElement("button");

      button.type = "button";
      button.className = "mood-option";
      button.textContent = feeling;

      button.addEventListener("click", () => {
        selectedFeeling = feeling;

        document.querySelectorAll(".mood-option").forEach(item => {
          item.classList.remove("selected");
        });

        button.classList.add("selected");
      });

      moodList.appendChild(button);
    });
  }


  /* =====================================
     24. 顯示雲端留言
  ===================================== */

  function renderNotes() {
    if (!stickyNotes) return;

    const categoryNotes = cloudNotes.filter(note => {
      return note.category === currentCategory;
    });

    stickyNotes.innerHTML = "";

    if (categoryNotes.length === 0) {
      const emptyMessage = document.createElement("p");

      emptyMessage.className = "empty-wall";
      emptyMessage.textContent =
        "The wall is waiting for your feelings.";

      stickyNotes.appendChild(emptyMessage);

    } else {
      categoryNotes.forEach(note => {
        const noteElement = document.createElement("div");

        noteElement.className = "sticky-note";

        const noteText = document.createElement("span");

        noteText.className = "sticky-note-text";
        noteText.textContent = note.message;

        const deleteButton = document.createElement("button");

        deleteButton.type = "button";
        deleteButton.className = "delete-note-button";
        deleteButton.textContent = "×";
        deleteButton.setAttribute("aria-label", "刪除這則留言");
        deleteButton.title = "刪除留言";

        deleteButton.addEventListener("click", () => {
          deleteNote(note.noteId);
        });

        const tilt = (Math.random() * 8 - 4).toFixed(1);

        noteElement.style.setProperty(
          "--tilt",
          `${tilt}deg`
        );

        noteElement.appendChild(noteText);
        noteElement.appendChild(deleteButton);

        stickyNotes.appendChild(noteElement);
      });
    }

    if (noteCount) {
      noteCount.textContent = `${categoryNotes.length} NOTES`;
    }
  }


  /* =====================================
     25. 刪除自己的留言
  ===================================== */

  async function deleteNote(noteId) {
    const confirmed = confirm(
      "確定要刪除這則心情留言嗎？\n刪除後將無法復原。"
    );

    if (!confirmed) return;

    const deleteButton = stickyNotes.querySelector(
      `.delete-note-button`
    );

    if (deleteButton) {
      deleteButton.disabled = true;
    }

    const sent = await sendCloudAction({
      action: "delete",
      noteId: noteId
    });

    if (!sent) {
      alert("目前無法連線至留言系統，請稍後再試。");
      await loadCloudNotes();
      return;
    }

    const loaded = await loadCloudNotes();

    if (!loaded) {
      alert("刪除請求已送出，但目前無法確認結果，請重新整理後查看。");
      return;
    }

    const stillExists = cloudNotes.some(
      note => note.noteId === noteId
    );

    if (stillExists) {
      alert("刪除尚未完成，請稍後再試。");
    } else {

      // GA4：只有確認留言已經消失後才記錄刪除事件
      trackGA4Event("delete_feeling", {
        category: currentCategory
      });

      alert("留言已刪除！");
    }

    renderNotes();
  }


  /* =====================================
     26. 發布自己的心情
  ===================================== */

  const postFeelingButton = document.getElementById("postFeeling");

  if (postFeelingButton) {
    postFeelingButton.addEventListener("click", async () => {
      if (isPostingNote) return;

      const customText = customFeeling
        ? customFeeling.value.trim()
        : "";

      const feelingText = customText || selectedFeeling;

      if (!feelingText) {
        alert("請先選擇一個心情，或寫下你現在的感受！");
        return;
      }

      if (feelingText.length > 500) {
        alert("留言最多只能輸入 500 個字。");
        return;
      }

      isPostingNote = true;
      postFeelingButton.disabled = true;

      const noteId = createId();

      const mood = selectedFeeling || "自訂心情";

      const sent = await sendCloudAction({
        action: "create",
        noteId: noteId,
        category: currentCategory,
        mood: mood,
        message: feelingText
      });

      if (!sent) {
        alert("目前無法連線至留言系統，請稍後再試。");
        isPostingNote = false;
        postFeelingButton.disabled = false;
        return;
      }

      const loaded = await loadCloudNotes();

      if (!loaded) {
        alert("留言請求已送出，但目前無法確認結果。請重新整理後查看，避免重複發布。");
        isPostingNote = false;
        postFeelingButton.disabled = false;
        return;
      }

      const savedNote = cloudNotes.find(
        note => note.noteId === noteId
      );

      if (!savedNote) {
        alert("目前尚未確認留言成功，請稍後重新整理查看。");
        isPostingNote = false;
        postFeelingButton.disabled = false;
        return;
      }

      // GA4：只有確認留言已成功寫入後才記錄發布事件
      trackGA4Event("post_feeling", {
        category: currentCategory
      });

      if (customFeeling) {
        customFeeling.value = "";
      }

      selectedFeeling = "";

      document.querySelectorAll(".mood-option").forEach(button => {
        button.classList.remove("selected");
      });

      renderNotes();

      alert("你的心情已經留在這個展覽空間了！");

      isPostingNote = false;
      postFeelingButton.disabled = false;
    });
  }


  /* =====================================
     27. 從便利貼牆回到展覽
  ===================================== */

  const returnToExhibition =
    document.getElementById("returnToExhibition");

  if (returnToExhibition) {
    returnToExhibition.addEventListener("click", () => {
      const galleryRoom = document.getElementById("galleryRoom");

      if (galleryRoom) {
        galleryRoom.scrollIntoView({
          behavior: "smooth",
          block: "start"
        });
      }
    });
  }


  /* =====================================
     28. 初始化
  ===================================== */

  updateCategory();

});
