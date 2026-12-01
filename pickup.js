let lastFocusedElement = null;

document.addEventListener('focusin', event => {
  lastFocusedElement = event.target;
}, true);

chrome.runtime.onMessage.addListener(
  (message, sender, sendResponse) => {

    if (message.type !== 'PICKUP_VALUE') return;

    const input = lastFocusedElement;

    if (!input || !input.isConnected) {
      sendResponse({
        success: false,
        error: 'Please select an input field first.'
      });
      return;
    }

    if (
      input instanceof HTMLInputElement ||
      input instanceof HTMLTextAreaElement
    ) {
      if (input.disabled || input.readOnly) {
        sendResponse({
          success: false,
          error: 'Input is not editable.'
        });
        return;
      }

      const setter = Object.getOwnPropertyDescriptor(
        Object.getPrototypeOf(input),
        'value'
      )?.set;

      setter.call(input, message.value);

      input.dispatchEvent(
        new Event('input', { bubbles: true })
      );

      input.dispatchEvent(
        new Event('change', { bubbles: true })
      );

      sendResponse({ success: true });
      return;
    }

    sendResponse({
      success: false,
      error: 'Selected element is not an input.'
    });
  }
);
