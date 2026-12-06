import { processProfilePhoto } from '../utils/profile-photo.js';

function initialsFor(name) {
  return String(name || '').trim().charAt(0).toUpperCase() || 'P';
}

function isSafePhotoSource(source) {
  if (typeof source !== 'string' || !source) {
    return false;
  }
  if (source.startsWith('data:image/jpeg;base64,')) {
    return true;
  }
  try {
    return new URL(source).protocol === 'https:';
  } catch (error) {
    return false;
  }
}

export function initializeProfilePhotoPicker(root) {
  if (!root) {
    return null;
  }

  const input = root.querySelector('[data-profile-photo-input]');
  const image = root.querySelector('[data-profile-photo-preview]');
  const fallback = root.querySelector('[data-profile-photo-fallback]');
  const status = root.querySelector('[data-profile-photo-status]');
  const removeButton = root.querySelector('[data-profile-photo-remove]');
  if (!input || !image || !fallback || !status) {
    return null;
  }

  let baseSource = '';
  let baseName = '';
  let selectedPhotoData = null;
  let removeSelected = false;
  let selectionError = null;
  let selectionVersion = 0;
  let processing = Promise.resolve();

  function showPhoto(source, name) {
    fallback.textContent = initialsFor(name);
    if (!isSafePhotoSource(source)) {
      image.removeAttribute('src');
      image.hidden = true;
      fallback.hidden = false;
      return;
    }

    const imageSource = source;
    image.onload = () => {
      if (image.getAttribute('src') !== imageSource) {
        return;
      }
      image.hidden = false;
      fallback.hidden = true;
    };
    image.onerror = () => {
      if (image.getAttribute('src') !== imageSource) {
        return;
      }
      image.hidden = true;
      fallback.hidden = false;
    };
    image.src = imageSource;
  }

  function setStatus(message, kind = '') {
    status.textContent = message;
    if (kind) {
      status.dataset.kind = kind;
    } else {
      delete status.dataset.kind;
    }
  }

  function updateRemoveButton() {
    if (removeButton) {
      removeButton.textContent = removeSelected ? 'Keep current photo' : 'Remove photo';
      removeButton.disabled = !removeSelected && !baseSource && !selectedPhotoData && !input.files?.length;
    }
  }

  function setCurrentPhoto(source, name) {
    baseSource = source || '';
    baseName = name || '';
    showPhoto(baseSource, baseName);
    updateRemoveButton();
  }

  function removePhoto() {
    if (removeSelected) {
      removeSelected = false;
      showPhoto(baseSource, baseName);
      setStatus('Current photo will be kept.', 'success');
      updateRemoveButton();
      return;
    }
    if (!baseSource && !selectedPhotoData && !input.files?.length) {
      return;
    }
    selectionVersion += 1;
    selectedPhotoData = null;
    removeSelected = Boolean(baseSource);
    selectionError = null;
    processing = Promise.resolve();
    input.value = '';
    showPhoto('', baseName);
    setStatus(
      removeSelected ? 'Photo will be removed when you save.' : 'Selected image cleared.',
      'success'
    );
    updateRemoveButton();
  }

  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (!file) {
      return;
    }

    const version = ++selectionVersion;
    selectedPhotoData = null;
    removeSelected = false;
    selectionError = null;
    setStatus('Preparing image…');
    updateRemoveButton();
    processing = processProfilePhoto(file)
      .then((photoData) => {
        if (version !== selectionVersion) {
          return;
        }
        selectedPhotoData = photoData;
        showPhoto(photoData, baseName);
        setStatus('Image resized and ready to save.', 'success');
        updateRemoveButton();
      })
      .catch((error) => {
        if (version !== selectionVersion) {
          return;
        }
        selectionError = error;
        input.value = '';
        showPhoto(baseSource, baseName);
        setStatus(error.message || 'The selected image could not be processed.', 'error');
        updateRemoveButton();
      });
  });
  removeButton?.addEventListener('click', removePhoto);

  return {
    async getSelectedPhotoData() {
      await processing;
      if (selectionError) {
        throw selectionError;
      }
      return selectedPhotoData;
    },
    async getSelection() {
      await processing;
      if (selectionError) {
        throw selectionError;
      }
      return { photoData: selectedPhotoData, remove: removeSelected };
    },
    setCurrentPhoto,
    removePhoto,
    refreshRemoveButton: updateRemoveButton,
    resetSelection(source, name) {
      selectionVersion += 1;
      selectedPhotoData = null;
      removeSelected = false;
      selectionError = null;
      processing = Promise.resolve();
      input.value = '';
      setCurrentPhoto(source, name);
      setStatus('');
    }
  };
}
