import { launchPath } from './launch';

describe('launchPath (where a tapped notification leads)', () => {
  it('a new message: the page that shows just that message, with the circle marks kept', () => {
    expect(launchPath({ url: '/friends/abc?incircle=friends', id: 'message-m1' })).toBe('/n?f=abc&m=m1&incircle=friends');
    expect(launchPath({ url: '/friends/abc?opencircle=work', id: 'message-m1' })).toBe('/n?f=abc&m=m1&opencircle=work');
    expect(launchPath({ url: '/friends/abc', id: 'message-m1' })).toBe('/n?f=abc&m=m1');
  });

  it('everything else: the page of the push', () => {
    expect(launchPath({ url: '/?incircle=friends', id: 'request-1' })).toBe('/?incircle=friends');
    expect(launchPath({ url: '/friends/abc/safebox', id: 'message-m1-box' })).toBe('/friends/abc/safebox');
    expect(launchPath({ url: '/friends/abc/safebox/object/7', id: 'reminder-7' })).toBe('/friends/abc/safebox/object/7');
    expect(launchPath({ url: '/friends/abc', id: '' })).toBe('/friends/abc');
  });

  it('never leaves the app', () => {
    expect(launchPath({ url: 'https://example.com/x', id: 'message-m1' })).toBe('/');
    expect(launchPath({ url: '//example.com/x', id: 'message-m1' })).toBe('/');
  });
});
