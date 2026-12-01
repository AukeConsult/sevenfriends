/** Pages where leaving or reloading would throw away what the person is busy with (sending a picture, the safebox, a form, setting up keys, paying ...). */
const BUSY_PAGE = /^\/(friends\/[^/]+\/(image|video|audio|safebox(\/.*)?|recovery|lock)|friends\/(add|join)(\/.*)?|profile\/picture|setup|settings\/(encryption|support)(\/.*)?|share|share-in|login(\/.*)?|auth\/.*|delete-account)$/;

/** Is the person in the middle of something? Then the page is not changed or reloaded under them. */
export function busy(): boolean {
  if (BUSY_PAGE.test(location.pathname)) return true;
  const field = document.activeElement;
  const typing = (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) && field.value.trim().length > 0;
  return typing || [...document.querySelectorAll('textarea')].some((area) => area.value.trim().length > 0); // a message that is written and not sent
}
