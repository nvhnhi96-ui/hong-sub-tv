"""How a Sony BRAVIA with HDR on puts an app's picture over the game (from the shop's pictures of 27/12/2026, 12:17): 2160 lines made of the app's 1080,
half-clear points times their clearness once more (law 2). p: the app's colours as handed over (0..255), a: clearness (0..1), v: the game's picture."""
import numpy as np, cv2
LIN = np.array([(i/255/12.92 if i/255 <= .04045 else ((i/255+.055)/1.055)**2.4) for i in range(256)], np.float32)
M = np.array([[.7274, .2293, .0433], [.03, .96, .01], [.0164, .188, .7956]], np.float32); MI = np.linalg.inv(M); LUM = np.array([.2126, .7152, .0722], np.float32)
lin = lambda c: np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4)
enc = lambda c: np.clip(np.where(c <= .0031308, c*12.92, 1.055*np.maximum(c, 1e-9)**(1/2.4)-.055), 0, 1)
_m1, _m2, _c1, _c2, _c3 = 2610/16384, 2523/32, 3424/4096, 2413/128, 2392/128
def pq(L): y = (np.maximum(L, 0)/1e4)**_m1; return ((_c1+_c2*y)/(1+_c3*y))**_m2
def ipq(V): v = np.maximum(V, 0)**(1/_m2); return 1e4*(np.maximum(v-_c1, 0)/(_c2-_c3*v))**(1/_m1)
def tv(p, a, v, law=2):
    """27/12/2026 17:36, from the pictures of the TV app 1.0.812 (a line 23% darker where a point is 40% covered, on purple and on white alike): the two pictures are mixed on the HDR curve, and an app's
    colour counts for its clearness to the power of 1.16"""
    H, W = a.shape; up = lambda z: cv2.resize(z.astype(np.float32), (W*2, H*2), interpolation=cv2.INTER_LINEAR)
    P, A, V = up(p)/255, up(a)[..., None], lin(up(v)/255); c = np.maximum(lin(P) @ MI.T.astype(np.float32), 0); y = c @ LUM; k = np.where(y > 1e-6, (np.maximum(y, 1e-6)/.64)**(1/1.026)/np.maximum(y, 1e-6), 0); c = c*k[..., None]
    return enc(ipq(pq(c*230)*A**1.16+(1-A)*pq(V*230))/230)*255
def tv3(p, a, v):
    """28/12/2026 16:25, from the pictures of the TV app 1.0.812 with three kinds of edges (soft 26/12.., hard 1.0.820, soft in stronger colours 1.0.824): a point counts as covered from half clear on, else the
    game shows; just outside a covered point one of the TV's fine rows is nearly black. (tv above said a soft edge comes out right: it does not)"""
    H, W = a.shape; D = np.repeat(np.repeat((a >= .5).astype(np.uint8), 2, 0), 2, 1); up = lambda z: cv2.resize(z.astype(np.float32), (W*2, H*2), interpolation=cv2.INTER_LINEAR)
    c = np.repeat(np.repeat(p.astype(np.float32), 2, 0), 2, 1)/255; V = lin(up(v)/255); c = np.maximum(lin(c) @ MI.T.astype(np.float32), 0); y = c @ LUM; k = np.where(y > 1e-6, (np.maximum(y, 1e-6)/.64)**(1/1.026)/np.maximum(y, 1e-6), 0); c = c*k[..., None]
    rim = cv2.dilate(D, np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]], np.uint8)) - D
    return enc(np.where(D[..., None] > 0, c, np.where(rim[..., None] > 0, V*.1, V)))*255
def plain(c, a, np_=1):
    """as Erase.plain: c not multiplied (0..255), a 0..1 -> what the TV app hands over"""
    c = c.astype(np.float32)
    if np_ == 0: return c*a[..., None]
    if np_ == 2: return c*(a**(1/2.2))[..., None]
    on = (a > 0).astype(np.float32); k = np.ones((3, 3), np.float32); s = cv2.filter2D(c*on[..., None], -1, k, borderType=cv2.BORDER_CONSTANT); n = cv2.filter2D(on, -1, k, borderType=cv2.BORDER_CONSTANT)
    return np.where(on[..., None] > 0, c, np.where(n[..., None] > 0, s/np.maximum(n[..., None], 1), 0))
