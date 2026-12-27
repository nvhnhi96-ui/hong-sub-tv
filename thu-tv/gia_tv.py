"""How a Sony BRAVIA with HDR on puts an app's picture over the game (from the shop's pictures of 27/12/2026, 12:17): 2160 lines made of the app's 1080,
half-clear points times their clearness once more (law 2). p: the app's colours as handed over (0..255), a: clearness (0..1), v: the game's picture."""
import numpy as np, cv2
LIN = np.array([(i/255/12.92 if i/255 <= .04045 else ((i/255+.055)/1.055)**2.4) for i in range(256)], np.float32)
M = np.array([[.7274, .2293, .0433], [.0691, .9195, .0114], [.0164, .188, .7956]], np.float32); MI = np.linalg.inv(M); LUM = np.array([.2126, .7152, .0722], np.float32)
lin = lambda c: np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4)
enc = lambda c: np.clip(np.where(c <= .0031308, c*12.92, 1.055*np.maximum(c, 1e-9)**(1/2.4)-.055), 0, 1)
def tv(p, a, v, law=2):
    H, W = a.shape; up = lambda z: cv2.resize(z.astype(np.float32), (W*2, H*2), interpolation=cv2.INTER_LINEAR)
    P, A, V = up(p)/255, up(a)[..., None], lin(up(v)/255); c = np.maximum(lin(P) @ MI.T.astype(np.float32), 0); y = c @ LUM; k = np.where(y > 1e-6, (np.maximum(y, 1e-6)/.69)**(1/1.06)/np.maximum(y, 1e-6), 0); c = c*k[..., None]
    return enc(c*(A if law == 2 else 1)+(1-A)*V)*255
def plain(c, a, np_=1):
    """as Erase.plain: c not multiplied (0..255), a 0..1 -> what the TV app hands over"""
    c = c.astype(np.float32)
    if np_ == 0: return c*a[..., None]
    if np_ == 2: return c*(a**(1/2.2))[..., None]
    on = (a > 0).astype(np.float32); k = np.ones((3, 3), np.float32); s = cv2.filter2D(c*on[..., None], -1, k, borderType=cv2.BORDER_CONSTANT); n = cv2.filter2D(on, -1, k, borderType=cv2.BORDER_CONSTANT)
    return np.where(on[..., None] > 0, c, np.where(n[..., None] > 0, s/np.maximum(n[..., None], 1), 0))
