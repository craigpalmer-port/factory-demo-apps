(function () {
  const ACCESS_CODE = 'office';
  const AUTH_KEY = 'office-plant-tracker-auth';
  const PLANTS_KEY = 'office-plant-tracker-plants';

  const {
    isDue,
    statusText,
    sortPlantsForDisplay,
    markWatered,
    createPlant,
  } = globalThis.PlantLogic;

  const signInScreen = document.getElementById('sign-in-screen');
  const appScreen = document.getElementById('app-screen');
  const signInForm = document.getElementById('sign-in-form');
  const signInError = document.getElementById('sign-in-error');
  const signOutBtn = document.getElementById('sign-out-btn');
  const plantList = document.getElementById('plant-list');
  const emptyMessage = document.getElementById('empty-message');
  const addPlantForm = document.getElementById('add-plant-form');

  function loadPlants() {
    try {
      const raw = localStorage.getItem(PLANTS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function savePlants(plants) {
    localStorage.setItem(PLANTS_KEY, JSON.stringify(plants));
  }

  function isSignedIn() {
    return sessionStorage.getItem(AUTH_KEY) === '1';
  }

  function showApp(signedIn) {
    signInScreen.hidden = signedIn;
    appScreen.hidden = !signedIn;
    if (signedIn) renderPlants();
  }

  function formatLastWatered(iso) {
    if (!iso) return 'Never';
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }

  function renderPlants() {
    const now = new Date();
    const plants = sortPlantsForDisplay(loadPlants(), now);
    plantList.innerHTML = '';

    if (plants.length === 0) {
      emptyMessage.hidden = false;
      return;
    }
    emptyMessage.hidden = true;

    for (const plant of plants) {
      const due = isDue(plant, now);
      const li = document.createElement('li');
      li.className = 'plant-item' + (due ? ' due' : '');

      const info = document.createElement('div');
      const name = document.createElement('p');
      name.className = 'plant-name';
      name.textContent = plant.name;
      const meta = document.createElement('p');
      meta.className = 'plant-meta';
      meta.textContent =
        'Every ' + plant.intervalDays + ' days · Last: ' + formatLastWatered(plant.lastWatered);
      info.append(name, meta);

      const actions = document.createElement('div');
      actions.style.display = 'flex';
      actions.style.flexDirection = 'column';
      actions.style.alignItems = 'flex-end';
      actions.style.gap = '0.35rem';

      const status = document.createElement('span');
      status.className = 'plant-status ' + (due ? 'due' : 'ok');
      status.textContent = statusText(plant, now);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'secondary';
      btn.textContent = 'Watered today';
      btn.addEventListener('click', () => {
        const all = loadPlants();
        const idx = all.findIndex((p) => p.id === plant.id);
        if (idx === -1) return;
        all[idx] = markWatered(all[idx], new Date());
        savePlants(all);
        renderPlants();
      });

      actions.append(status, btn);
      li.append(info, actions);
      plantList.appendChild(li);
    }
  }

  signInForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('access-code');
    if (input.value === ACCESS_CODE) {
      sessionStorage.setItem(AUTH_KEY, '1');
      signInError.style.display = 'none';
      showApp(true);
      input.value = '';
    } else {
      signInError.textContent = 'Incorrect access code.';
      signInError.style.display = 'block';
    }
  });

  signOutBtn.addEventListener('click', () => {
    sessionStorage.removeItem(AUTH_KEY);
    showApp(false);
  });

  addPlantForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const nameInput = document.getElementById('plant-name');
    const intervalInput = document.getElementById('plant-interval');
    const name = nameInput.value.trim();
    const intervalDays = Number(intervalInput.value);
    if (!name || !Number.isInteger(intervalDays) || intervalDays < 1) return;

    const plant = createPlant({
      id: 'p-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name,
      intervalDays,
    });
    const plants = loadPlants();
    plants.push(plant);
    savePlants(plants);
    nameInput.value = '';
    intervalInput.value = '7';
    renderPlants();
  });

  showApp(isSignedIn());
})();