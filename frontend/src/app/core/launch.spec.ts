import { launchPath, startPath } from './launch';

describe('launchPath (where a tapped notification leads)', () => {
  it('a message or a poke: the notification page with it on top, with the circle marks kept', () => {
    expect(launchPath({ url: '/friends/abc?incircle=friends', id: 'message-a-b_1', title: 'Poke from Anna' })).toBe('/n?tap=message-a-b_1&incircle=friends');
    expect(launchPath({ url: '/friends/abc?opencircle=work', id: 'message-m1' })).toBe('/n?tap=message-m1&opencircle=work');
  });

  it('everything else with a title: the notification page too', () => {
    expect(launchPath({ url: '/?incircle=friends', id: 'request-1', title: 'Anna wants to be your friend' })).toBe('/n?tap=request-1&incircle=friends');
    expect(launchPath({ url: '/friends/abc/safebox/object/7', id: 'reminder-7', title: 'Anna' })).toBe('/n?tap=reminder-7');
  });

  it('without an event (a link of the website, a poke opened while the app was in front): the address itself', () => {
    expect(launchPath({ url: '/friends/abc?incircle=friends', id: '' })).toBe('/friends/abc?incircle=friends');
    expect(launchPath({ url: '/?incircle=friends', id: 'request-1' })).toBe('/?incircle=friends');
  });

  it('never leaves the app', () => {
    expect(launchPath({ url: 'https://example.com/x', id: 'message-m1' })).toBe('/');
    expect(launchPath({ url: '//example.com/x', id: 'message-m1' })).toBe('/');
  });
});

describe('startPath (the address a start is changed to)', () => {
  it('the start page, and the address of a push: the notification page', () => {
    expect(startPath('/', '', '')).toBe('/n?open=1');
    expect(startPath('/', '?incircle=friends', '')).toBe('/n?open=1&incircle=friends');
    expect(startPath('/friends/abc', '?opencircle=work', '')).toBe('/n?open=1&opencircle=work');
  });

  it('a link, something shared, a page loaded again: left as it is', () => {
    expect(startPath('/', '?friend=abc', '')).toBeNull();
    expect(startPath('/friends/abc', '', '')).toBeNull();
    expect(startPath('/friends/join', '?code=x', '')).toBeNull();
    expect(startPath('/share-in', '?text=hi', '')).toBeNull();
  });
});
