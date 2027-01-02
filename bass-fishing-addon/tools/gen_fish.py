#!/usr/bin/env python3
"""The fish: geometry (swimming and hand-held), skin and animations.
usage: gen_fish.py [largemouth_bass|smallmouth_bass|rainbow_trout|brown_trout|bluegill|peacock_bass|golden_dorado|golden_mahseer|asian_arowana|barramundi|common_carp]

Units: 1 = one model pixel (16 = one block). t = distance behind the snout,
48 = whole fish. The fish faces -Z.
"""
import math, sys
import numpy as np
from plates import *

Z0, Y0 = -20.0, 8.0          # snout z, height of the mid axis
KIND = sys.argv[1] if len(sys.argv) > 1 else 'largemouth_bass'
TROUT, SMALL, GILL = (KIND == k for k in ('rainbow_trout', 'smallmouth_bass', 'bluegill'))
PEA, DOR, MAH, BROWN = (KIND == k for k in ('peacock_bass', 'golden_dorado', 'golden_mahseer', 'brown_trout'))
ARO, BARRA, CARP = (KIND == k for k in ('asian_arowana', 'barramundi', 'common_carp')); PHOTO = ARO or BARRA or CARP       # measured off photographs
M = Model(256, 256, 4.9 if GILL else 5.6 if ARO or BARRA else 5.3 if CARP else 5.8 if PEA or DOR or MAH else 5.3)
RAIN = TROUT; TROUT = TROUT or BROWN                 # the brown trout is a trout under another head and skin
if GILL: M.lap = .15, .22
BLACK = KIND in ('largemouth_bass', 'smallmouth_bass'); NEW = PEA or DOR or MAH or PHOTO

# ---------------------------------------------------------------- outline
top = curve([(0,-.1),(.5,.35),(1.7,1.25),(4.5,3.4),(8.9,5.85),(12.8,7.15),(16.6,7.85),(21,7.75),(24.6,7.1),
             (27.5,6.1),(30.6,4.7),(33.4,3.5),(35.7,3.1),(38,3.1),(41,3.6)])
bot = curve([(0,-1.0),(.5,-1.5),(1.7,-2.65),(3.8,-4.2),(5.8,-5.4),(8,-6.3),(10.5,-6.9),(14.6,-7.45),(18.5,-7.75),
             (23.5,-7.65),(28,-6.3),(31,-4.5),(33.4,-3.1),(35.7,-2.45),(38,-2.35),(41,-2.8)])
wid = curve([(0,.95),(.5,1.45),(1.7,2.15),(3.8,2.95),(6,3.55),(9,4.25),(12,4.75),(14.5,4.8),(18.5,4.6),
             (23,4.05),(27,3.2),(31,2.25),(35,1.35),(38,.95),(41,.4)])
mouth = curve([(0,-.42),(.8,-.95),(3,-2.75),(5,-4.3),(6.3,-5.2),(7,-5.6)])      # lip line: short and steep
HINGE, MOUTH_END = (6.5, -5.15), 6.4
EYE = (4.65, 1.25, 1.0)                              # t, y, radius
LIP_A, LIP_B, LIP_W = np.array([.55, -.55]), np.array([6.55, -4.75]), 1.   # upper lip bone: ends and breadth
HL = HD = HW = 1.                                    # head length, depth and width against the largemouth's
JOINTS = [14.4, 19.5, 24.75, 28.9, 32.5, 35.8, 39.0]
if SMALL:                                            # same build, but the mouth stops short of the eye's rear edge
    mouth = curve([(0,-.42),(.8,-.90),(2.4,-1.95),(4,-3.0),(5,-3.6),(5.7,-3.95)])
    HINGE, MOUTH_END, EYE = (5.15, -3.65), 5.0, (4.35, 1.2, .98)
    LIP_A, LIP_B, LIP_W = np.array([.5, -.5]), np.array([5.0, -3.25]), .74
if TROUT:                                            # traced from the reference: blunt snout, arched back, flat belly, thick tail root
    top = curve([(0,.10),(.5,.72),(1.5,1.28),(3.8,2.75),(6.2,3.9),(8.6,4.75),(10.9,5.3),(13.3,5.65),(15.7,5.95),(18,6.14),(20.4,6.15),(22.7,5.92),(25.1,5.45),(27.5,4.92),(29.8,4.4),(32.2,3.86),(34.6,3.32),(37,2.85),(39.3,2.65),(41,2.95)])
    bot = curve([(0,-1.5),(.5,-1.82),(1.5,-2.3),(3.8,-3.24),(6.2,-3.84),(8.6,-4.14),(11.9,-4.34),(15.7,-4.55),(20.4,-4.65),(22.7,-4.58),(25.1,-4.4),(27.5,-4.12),(29.8,-3.7),(32.2,-3.1),(34.6,-2.4),(37,-1.84),(39.3,-1.72),(41,-2.1)])
    wid = curve([(0,.72),(.5,1.12),(1.5,1.55),(3.8,2.15),(6.2,2.65),(8.6,3.0),(12,3.3),(16,3.45),(20,3.35),(25,2.85),(30,2.1),(35,1.25),(38,.9),(41,.4)])
    mouth = curve([(0,-1.0),(.8,-1.2),(2.2,-1.78),(4.2,-2.72),(5.4,-3.28),(6,-3.55)])
    HINGE, MOUTH_END, EYE = (5.5, -3.2), 5.3, (4.05, -.40, .70)
    LIP_A, LIP_B, LIP_W = np.array([.7, -.98]), np.array([5.5, -3.08]), .50
    HL, HD, HW = .765, .70, .70
    JOINTS = [11.0, 17.0, 22.6, 27.4, 31.6, 35.4, 39.0]
if RAIN:                                             # from photographs: short round head, big eye close to the snout, deep even body, fuller belly
    top = curve([(0,.05),(.4,.80),(1.3,1.62),(3.0,2.62),(5.0,3.42),(7.5,4.20),(10,4.82),(13,5.38),(16,5.76),(19,5.92),(21.5,5.84),(24,5.50),(27,4.90),(30,4.16),(33,3.44),(35.5,2.94),(37.5,2.70),(39.3,2.66),(41,2.95)])
    bot = curve([(0,-1.35),(.4,-1.86),(1.3,-2.52),(3.0,-3.30),(5.0,-3.92),(7.5,-4.46),(10,-4.84),(13,-5.14),(17,-5.36),(21,-5.34),(24,-5.10),(27,-4.62),(30,-3.84),(32.5,-3.04),(35,-2.36),(37.3,-1.98),(39.3,-1.90),(41,-2.2)])
    wid = curve([(0,.80),(.4,1.25),(1.3,1.78),(3.0,2.34),(5.0,2.76),(7.5,3.14),(10,3.42),(14,3.70),(18,3.72),(22,3.42),(26,2.84),(30,2.14),(34,1.48),(38,1.0),(41,.45)])
    mouth = curve([(0,-.78),(.8,-1.02),(2.0,-1.58),(3.6,-2.38),(4.6,-2.88),(5.2,-3.15)])
    HINGE, MOUTH_END, EYE = (4.75, -2.85), 4.55, (3.75, .42, .90)
    LIP_A, LIP_B, LIP_W = np.array([.55, -.78]), np.array([4.75, -2.72]), .50
    HL, HD = .735, .76; JOINTS = [10.6, 16.8, 22.5, 27.4, 31.6, 35.4, 39.0]
if GILL:                                             # a deep, thin plate of a fish: small upturned mouth, big eye, steep nape
    top = curve([(0,.25),(.5,1.05),(1.7,2.35),(4,4.35),(7,6.65),(10,8.65),(13,10.0),(16,10.7),(19,10.6),(22.5,9.6),(26,7.8),(29,5.85),(32,4.05),(34.5,3.15),(37,2.85),(39,2.85),(41,3.3)])
    bot = curve([(0,-.75),(.5,-1.35),(1.7,-2.55),(4,-4.6),(7,-6.8),(10,-8.3),(13.5,-9.2),(17,-9.3),(21,-8.6),(25,-7.0),(28.5,-4.95),(31.5,-3.35),(34.5,-2.55),(37,-2.35),(39,-2.35),(41,-2.8)])
    wid = curve([(0,.75),(.5,1.15),(1.7,1.75),(4,2.55),(7,3.2),(10,3.65),(13.5,3.85),(17,3.7),(22,3.1),(27,2.25),(31,1.6),(35,1.05),(38,.8),(41,.35)])
    mouth = curve([(0,-.22),(.8,-.72),(2,-1.55),(3,-2.3),(3.7,-2.85)])
    HINGE, MOUTH_END, EYE = (3.4, -2.6), 3.2, (5.55, 1.15, 1.42)
    LIP_A, LIP_B, LIP_W = np.array([.35, -.30]), np.array([3.3, -2.35]), .52
    HL, HD, HW = .87, 1.22, .80
    JOINTS = [12.55, 18.0, 23.2, 27.6, 31.6, 35.4, 39.0]

JUT, NOSE, CHIN, GILL0 = 0., ((-.42, 1.4) if TROUT else (-.1, 1.0)), (-1.27 if TROUT else -.7), None         # how far the lower jaw sticks out; blunt ends of snout and chin
if RAIN: NOSE, CHIN = (-.30, 1.35), -1.1
if BROWN:                                            # longer, heavier wedge of a head; the jaw runs on well past the eye
    top = curve([(0,-.30),(.5,.28),(1.5,.92),(3.8,2.05),(6.2,3.35),(8.6,4.5),(10.9,5.25),(13.3,5.65),(15.7,5.95),(18,6.14),(20.4,6.15),(22.7,5.92),(25.1,5.45),(27.5,4.92),(29.8,4.4),(32.2,3.86),(34.6,3.32),(37,2.85),(39.3,2.65),(41,2.95)])
    bot = curve([(0,-2.0),(.5,-2.5),(1.5,-3.05),(3.8,-3.8),(6.2,-4.2),(8.6,-4.34),(11.9,-4.38),(15.7,-4.55),(20.4,-4.65),(22.7,-4.58),(25.1,-4.4),(27.5,-4.12),(29.8,-3.7),(32.2,-3.1),(34.6,-2.4),(37,-1.84),(39.3,-1.72),(41,-2.1)])
    wid = curve([(0,.86),(.5,1.32),(1.5,1.82),(3.8,2.45),(6.2,2.88),(8.6,3.12),(12,3.3),(16,3.45),(20,3.35),(25,2.85),(30,2.1),(35,1.25),(38,.9),(41,.4)])
    mouth = curve([(0,-1.2),(.8,-1.38),(2.5,-1.95),(5,-2.85),(6.6,-3.4),(7.4,-3.65)])
    HINGE, MOUTH_END, EYE = (6.75, -3.3), 6.5, (4.55, .28, .84)
    LIP_A, LIP_B, LIP_W = np.array([.6, -1.12]), np.array([6.85, -3.1]), .62
    JUT, NOSE, CHIN, GILL0 = .30, (-.75, 1.0), -1.6, 7.15
# the next three follow outlines the player drew over an earlier version
if PEA:                                              # long body, a quarter of it head; level back that drops behind the soft dorsal, straight belly
    top = curve([(0,.45),(.5,1.0),(2,1.85),(4,3.1),(6.5,4.7),(8.3,5.7),(10.5,6.35),(13.5,6.6),(17.5,6.75),(21.5,6.65),(25,6.5),(27.8,6.2),(30,5.45),(32,4.45),(33.6,3.75),(35.5,3.25),(37.5,3.0),(39,2.95),(41,3.25)])
    bot = curve([(0,-1.45),(.5,-2.05),(1.7,-2.75),(4,-3.7),(6,-4.3),(8.5,-4.8),(11.5,-5.25),(14,-5.55),(17,-5.7),(21,-5.85),(25,-6.0),(27.2,-5.75),(29.3,-5.05),(31.2,-4.1),(33,-3.3),(35,-2.8),(37,-2.5),(39,-2.35),(41,-2.7)])
    wid = curve([(0,.85),(.5,1.3),(1.7,1.9),(4,2.65),(6.5,3.25),(9,3.65),(12,3.85),(17,3.85),(22,3.6),(26,3.1),(30,2.35),(34,1.65),(38,1.1),(41,.45)])
    mouth = curve([(0,-.5),(.8,-.85),(2.5,-1.7),(4,-2.5),(5.1,-3.0),(5.8,-3.3)])
    HINGE, MOUTH_END, EYE = (5.3, -2.95), 5.1, (5.4, 2.15, .95)
    LIP_A, LIP_B, LIP_W = np.array([.45, -.5]), np.array([5.4, -2.65]), .72; JUT, CHIN = .45, -1.0
    HL = HD = HW = .80; JOINTS = [11.5, 17.2, 22.8, 27.6, 31.8, 35.6, 39.0]
if DOR:                                              # smooth arch from the lip to the dorsal, small deep head, steep mouth, thick back
    top = curve([(0,.55),(.5,1.15),(1.7,1.95),(3,2.65),(5,3.55),(7,4.4),(8.5,5.1),(10.5,5.7),(14,6.2),(17,6.4),(20,6.3),(23,5.9),(26,5.35),(29,4.75),(31.5,4.25),(33.5,3.75),(35.5,3.1),(37.5,2.75),(39.3,2.7),(41,3.0)])
    bot = curve([(0,-1.65),(.5,-2.35),(1.7,-3.3),(3,-3.85),(5,-4.35),(7,-4.7),(9,-5.0),(12,-5.35),(15,-5.55),(18.5,-5.68),(22,-5.62),(25,-5.52),(27,-5.3),(29,-4.6),(31,-3.75),(33,-2.95),(35,-2.25),(37,-1.95),(39.3,-1.85),(41,-2.15)])
    wid = curve([(0,.95),(.5,1.4),(1.7,1.95),(4,2.6),(6.5,3.2),(9,3.6),(12,3.85),(16,3.9),(20,3.7),(24,3.2),(28,2.5),(32,1.8),(36,1.15),(38,.95),(41,.42)])
    mouth = curve([(0,-.3),(.8,-.62),(2.3,-1.5),(3.8,-2.6),(5.1,-3.4),(5.7,-3.7)])
    HINGE, MOUTH_END, EYE = (5.25, -3.35), 5.0, (3.95, .85, .76)
    LIP_A, LIP_B, LIP_W = np.array([.4, -.3]), np.array([5.3, -3.1]), .58
    HL, HD, HW = .725, .82, .80; NOSE, CHIN, JUT = (.1, 1.0), -.95, .22
    JOINTS = [11.1, 16.8, 22.4, 27.2, 31.5, 35.4, 39.0]
if MAH:                                              # slim and nearly level above and below, stepping up to a thin tail behind the anal fin; pointed snout over a low mouth
    top = curve([(0,.3),(.5,.6),(1.6,1.0),(2.9,1.7),(5.7,2.75),(7.1,3.3),(9.5,3.95),(12.3,4.4),(15.2,4.6),(18,4.52),(21,4.25),(24.6,3.85),(29.4,3.3),(33,2.95),(35.2,2.65),(37,2.5),(39,2.6),(41,2.95)])
    bot = curve([(0,-1.15),(.5,-1.5),(1.7,-1.95),(2.8,-2.2),(4.3,-2.45),(6,-2.65),(8.5,-2.95),(11.4,-3.15),(14.2,-3.4),(18,-3.6),(21,-3.75),(24.6,-3.9),(26.8,-3.75),(28.4,-3.2),(30.2,-2.45),(32,-1.95),(34.5,-1.9),(37,-2.05),(39,-2.2),(41,-2.55)])
    wid = curve([(0,.75),(.5,1.15),(1.7,1.7),(4,2.4),(6.5,2.95),(9,3.35),(12,3.65),(17,3.75),(22,3.55),(26,3.0),(30,2.3),(34,1.6),(37,1.15),(39,.9),(41,.4)])
    mouth = curve([(0,-.5),(.8,-.75),(2,-1.2),(3,-1.6),(3.6,-1.85)])
    HINGE, MOUTH_END, EYE = (3.5, -1.75), 3.3, (4.9, .95, .66)
    LIP_A, LIP_B, LIP_W = np.array([.35, -.42]), np.array([3.65, -1.62]), .52
    HL, HD, HW = .745, .60, .64; NOSE, CHIN, JUT = (-.1, 1.0), -.85, -.30
    JOINTS = [10.6, 16.4, 22.2, 27.2, 31.5, 35.4, 39.0]
# The last three carry the head off the axis: the arowana's snout is level with its back, the other two feed low. Their numbers are
# heights in the side view; `AXIS` is the line the cross-sections are centred on, and everything below works in heights from it.
AXIS, SQ = (lambda t: 0. * np.asarray(t, float)), .92                          # SQ: roundness of the section, lower is slab-sided
if ARO:                                              # level back carried on under the dorsal fin, straight run from the chin down to the breast, sudden slim tail root
    AXIS = curve([(0,3.55),(1,2.75),(2.5,1.7),(4.5,.75),(7,.2),(9,0),(48,0)]); SQ = .76
    top = curve([(0,3.85),(.5,4.0),(1.2,4.12),(2.5,4.28),(4.5,4.6),(7,5.15),(10,5.7),(13,5.95),(16,6.05),(20,5.72),(24,5.4),(28,5.05),(30,5.05),(32,4.95),(34,4.45),(36,3.5),(37,2.7),(38,2.0),(39,1.8),(41,2.1)])
    bot = curve([(0,3.25),(.5,2.35),(1.5,.45),(3,-1.65),(5,-3.5),(6.5,-4.25),(8.5,-5.05),(11,-5.9),(14,-6.3),(18,-6.7),(22,-7.0),(26,-7.1),(28.5,-7.2),(30,-7.1),(31.5,-6.75),(33.5,-5.75),(35,-4.55),(36.2,-3.35),(37.4,-2.5),(39,-2.2),(41,-2.5)])
    wid = curve([(0,.65),(.5,1.0),(1.6,1.55),(3.5,2.3),(5.7,2.95),(8,3.45),(11,3.85),(15,4.0),(20,3.85),(25,3.4),(29,2.8),(33,2.0),(36,1.4),(39,1.0),(41,.45)])
    mouth = curve([(0,3.55),(.7,3.2),(1.3,2.35),(2,1.35),(2.9,.1),(3.7,-1.05),(4.2,-1.6)])
    HINGE, MOUTH_END, EYE = (3.8, -1.25), 3.65, (4.2, 2.72, 1.08)
    LIP_A, LIP_B, LIP_W = np.array([.75, 3.55]), np.array([3.95, -1.05]), .60; NOSE, CHIN, JUT = (3.7, .75), 3.3, .25
    HL, HD, HW = .70, .78, .80; JOINTS = [10.4, 16.6, 22.4, 27.6, 31.8, 35.6, 39.0]
if BARRA:                                            # long low snout, dished forehead rising to a high shoulder, thick tail root
    AXIS = curve([(0,-1.85),(1.5,-1.55),(4,-1.05),(7,-.45),(10,0),(48,0)]); SQ = .86
    top = curve([(0,-1.35),(.5,-.80),(1.6,-.05),(3,.68),(4.6,1.42),(6.2,2.3),(8,3.55),(9.8,5.0),(11.6,6.25),(13.6,7.15),(16.5,7.8),(19.5,8.0),(23,7.75),(26.5,7.2),(29.5,6.3),(31.7,5.1),(33.7,3.95),(35.7,3.2),(37.5,2.9),(39,2.9),(41,3.3)])
    bot = curve([(0,-2.35),(.5,-2.75),(1.6,-3.2),(3.5,-3.85),(6,-4.6),(9,-5.4),(12.5,-6.05),(16,-6.4),(20,-6.45),(24,-6.1),(27.5,-5.5),(30,-4.65),(32,-3.7),(34,-2.95),(36,-2.6),(39,-2.55),(41,-2.9)])
    wid = curve([(0,.95),(.5,1.45),(1.6,2.05),(3.5,2.75),(6,3.45),(9,4.15),(12,4.7),(16,5.0),(20,4.8),(24,4.2),(28,3.3),(32,2.3),(35.5,1.65),(39,1.15),(41,.5)])
    mouth = curve([(0,-1.8),(.8,-1.95),(2.4,-2.42),(4.2,-3.05),(5.6,-3.6),(6.3,-3.9)])
    HINGE, MOUTH_END, EYE = (5.9, -3.7), 5.6, (3.75, -.05, .80)
    LIP_A, LIP_B, LIP_W = np.array([.45, -1.72]), np.array([6.1, -3.42]), .80; NOSE, CHIN, JUT = (-1.6, .9), -2.1, .55
    HL, HD, HW = .87, .84, .86; JOINTS = [12.5, 18.0, 23.2, 28.0, 32.0, 35.7, 39.0]
if CARP:                                             # round back and belly, bluntly pointed head, small thick-lipped mouth set low
    AXIS = curve([(0,-2.75),(1.5,-2.15),(4,-1.45),(7,-.95),(10,-.3),(12,0),(48,0)]); SQ = .88
    top = curve([(0,-2.05),(.3,-1.5),(1,-.65),(2,.4),(4,1.85),(6,2.85),(7.7,3.75),(9,4.65),(10.5,5.65),(12.5,6.75),(14.5,7.55),(16.5,7.9),(20,7.75),(24,7.3),(27,6.6),(30,5.6),(33.5,4.1),(36,3.45),(38.5,3.2),(41,3.6)])
    bot = curve([(0,-3.45),(.4,-3.85),(1,-4.15),(2.5,-4.55),(5,-5.0),(8,-5.8),(11,-6.75),(14,-7.45),(18,-7.95),(22,-8.15),(24.5,-7.95),(27,-7.15),(29,-5.9),(31,-4.3),(33,-3.05),(35,-2.5),(38,-2.5),(41,-2.95)])
    wid = curve([(0,.95),(.4,1.45),(1.3,2.05),(2.8,2.75),(4.8,3.45),(7,4.05),(9.5,4.6),(13,5.1),(17,5.3),(21,5.0),(25,4.2),(29,3.1),(32.5,2.2),(36,1.55),(39,1.15),(41,.5)])
    mouth = curve([(0,-3.15),(.7,-3.3),(1.6,-3.58),(2.4,-3.9),(3.1,-4.25)])
    HINGE, MOUTH_END, EYE = (2.6, -3.95), 2.45, (4.35, .45, .80)
    LIP_A, LIP_B, LIP_W = np.array([.3, -3.05]), np.array([2.7, -3.85]), .62; NOSE, CHIN, JUT = (-2.35, 1.05), -3.35, -.10
    HL, HD, HW = .76, .92, .86; JOINTS = [11.0, 16.8, 22.3, 27.3, 31.6, 35.5, 39.0]
if PHOTO:                                            # from here on heights are measured from `AXIS`
    top, bot, mouth = ((lambda t, f=f: f(t) - AXIS(t)) for f in (top, bot, mouth)); lower_ = lambda q: (q[0], float(q[1] - AXIS(q[0]))) + tuple(q[2:])
    HINGE, EYE, LIP_A, LIP_B = lower_(HINGE), lower_(EYE), np.array(lower_(LIP_A)), np.array(lower_(LIP_B)); NOSE = (NOSE[0] - float(AXIS(.13)), NOSE[1]); CHIN -= float(AXIS(0))
if GILL0 is None: GILL0 = 8.6*HL

def ring(t, phi):
    """Surface point; phi runs 0 (back) to pi (belly) on the +X side."""
    s, c = np.sin(phi), np.cos(phi)
    x = wid(t) * np.abs(s) ** SQ
    y = np.where(c >= 0, top(t), -bot(t)) * np.sign(c) * np.abs(c) ** .96
    return np.array([x, y + Y0 + AXIS(t), t + Z0], float)
def phi_at(t, y):
    lim = top(t) if y >= 0 else -bot(t)
    c = min(1, abs(y) / max(1e-6, float(lim))) ** (1 / .96)
    return math.acos(c if y >= 0 else -c)
def half_width(t, y):
    lim = np.maximum(np.where(y >= 0, top(t), -bot(t)), 1e-6)
    return wid(t) * (1 - np.clip(np.abs(y) / lim, 0, 1) ** (2 / .96)) ** (SQ / 2)
def at(t, y=0., x=0.): return np.array([x, Y0 + y + float(AXIS(t)), Z0 + t])
def ty(P): t = P[...,2] - Z0; return t, P[...,1] - Y0 - AXIS(t)

# ---------------------------------------------------------------- skin
SKIN_H = [-1.0, -.62, -.48, -.36, -.12, .08, .28, .45, .68, 1.0]
SKIN_C = np.array([[247,243,216],[240,236,210],[219,220,200],[200,206,190],[184,192,174],
                   [160,169,146],[118,131,102],[86,98,73],[64,75,55],[45,53,41]], float)
DARK = (34, 41, 34)
PALE = (205, 203, 182)
IRIS = (214, 194, 128)
if SMALL:                                            # bronze, with a red eye
    SKIN_C = np.array([[242,236,212],[232,222,190],[210,192,146],[190,166,112],[172,144,90],[152,124,74],[125,101,60],[98,80,49],[74,62,41],[52,46,34]], float)
    DARK, PALE, IRIS = (54, 41, 25), (212, 192, 146), (206, 84, 42)
if TROUT:                                            # olive gold back, silver shoulder, soft rose band, silver-grey flank, white belly
    SKIN_H = [-1.0, -.86, -.70, -.44, -.26, -.04, .09, .20, .36, .54, .74, .90, 1.0]
    SKIN_C = np.array([[240,210,200],[244,238,230],[222,221,211],[208,208,198],[221,194,185],[222,180,171],[232,208,200],[246,244,236],[241,237,214],[214,205,148],[168,157,98],[122,113,70],[92,86,56]], float)
    DARK, PALE = (42, 41, 30), (222, 222, 212)
    IRIS = (196, 184, 140)
if GILL:                                             # dark olive back, blue-green flank, copper to yellow breast
    SKIN_H = [-1.0, -.80, -.60, -.42, -.22, .0, .22, .42, .62, .82, 1.0]
    SKIN_C = np.array([[243,222,150],[238,206,118],[214,190,112],[160,174,126],[112,158,142],[90,146,144],[80,128,120],[70,100,84],[58,76,58],[46,58,44],[38,46,36]], float)
    DARK, PALE = (28, 38, 36), (150, 158, 116)
    IRIS = (158, 84, 46)

if RAIN:                                             # green olive back, silver flank under a rose band, white belly
    SKIN_H = [-1.0, -.84, -.62, -.40, -.20, -.06, .10, .22, .36, .52, .70, .88, 1.0]
    SKIN_C = np.array([[250,247,242],[247,245,240],[236,237,232],[224,227,224],[222,206,204],[222,160,158],[220,142,142],[222,188,178],[214,214,194],[170,174,134],[124,132,92],[88,98,66],[66,76,50]], float)
    DARK, PALE, IRIS = (26, 30, 24), (224, 228, 222), (206, 190, 126)

LIP_PALE, LIP_DEEP = ((232, 226, 210), (164, 152, 122)) if TROUT else ((142, 142, 108), (92, 94, 66)) if GILL else ((190, 197, 188), (112, 122, 118))
JAW, JAW_LIP = ((216, 210, 200), (222, 214, 204)) if TROUT else ((150, 146, 104), (112, 122, 118)) if GILL else ((214, 212, 196), (112, 122, 118))
if BROWN:                                            # butter and brown
    SKIN_H = [-1.0, -.84, -.62, -.38, -.12, .12, .36, .60, .82, 1.0]
    SKIN_C = np.array([[252,240,206],[255,236,174],[252,222,134],[244,206,104],[230,188,84],[206,162,72],[172,132,62],[134,102,52],[100,78,43],[76,60,37]], float)
    DARK, PALE, IRIS = (38, 30, 22), (226, 206, 146), (212, 170, 84)
    LIP_PALE, LIP_DEEP, JAW, JAW_LIP = (214, 188, 122), (138, 112, 66), (232, 212, 160), (206, 180, 118)
if PEA:                                              # olive gold with an orange belly
    SKIN_H = [-1.0, -.82, -.62, -.40, -.16, .08, .32, .54, .76, 1.0]
    SKIN_C = np.array([[255,140,52],[255,152,54],[254,184,70],[248,206,88],[232,204,88],[206,190,80],[172,168,70],[136,142,62],[102,114,56],[74,86,48]], float)
    DARK, PALE, IRIS = (28, 30, 22), (226, 200, 104), (204, 48, 32)
    LIP_PALE, LIP_DEEP, JAW, JAW_LIP = (196, 184, 92), (128, 124, 58), (255, 160, 66), (222, 190, 84)
if DOR:                                              # gold all over
    SKIN_H = [-1.0, -.80, -.58, -.32, -.06, .18, .42, .64, .84, 1.0]
    SKIN_C = np.array([[255,234,150],[255,220,112],[255,208,84],[252,198,68],[244,188,60],[230,176,56],[204,160,54],[170,138,52],[132,114,48],[98,88,44]], float)
    DARK, PALE, IRIS = (44, 38, 24), (244, 200, 92), (240, 206, 96)
    LIP_PALE, LIP_DEEP, JAW, JAW_LIP = (236, 172, 58), (138, 86, 32), (255, 196, 80), (156, 98, 38)
if MAH:                                              # silver-grey back, yellow and orange along the flank, cream belly
    SKIN_H = [-1.0, -.80, -.56, -.30, -.05, .20, .44, .68, .87, 1.0]
    SKIN_C = np.array([[255,248,222],[255,240,186],[255,220,126],[255,200,88],[250,200,104],[234,202,136],[204,186,142],[172,160,128],[142,134,112],[116,110,96]], float)
    DARK, PALE, IRIS = (74, 70, 60), (232, 226, 206), (190, 166, 112)
    LIP_PALE, LIP_DEEP, JAW, JAW_LIP = (214, 186, 142), (150, 120, 86), (240, 230, 204), (196, 164, 118)

if ARO:                                              # red tail golden: back a solid dark maroon brown, then rows of great gold-rimmed scales, plain gold belly
    SKIN_H = [-1.0, -.72, -.40, -.05, .25, .44, .56, .72, 1.0]
    SKIN_C = np.array([[250,206,116],[242,182,72],[232,168,60],[214,148,54],[178,116,52],[118,72,42],[78,46,33],[60,36,28],[48,30,26]], float)
    DARK, PALE, IRIS = (36, 20, 18), (255, 224, 140), (120, 58, 30)
    LIP_PALE, LIP_DEEP, JAW, JAW_LIP = (246, 206, 116), (176, 116, 48), (244, 192, 92), (232, 172, 74)
if BARRA:                                            # pewter back with a bronze cast, bright silver from the middle down, white belly
    SKIN_H = [-1.0, -.78, -.52, -.26, .0, .24, .46, .68, .86, 1.0]
    SKIN_C = np.array([[255,254,246],[250,250,242],[240,243,238],[226,231,226],[204,210,202],[170,174,160],[124,126,108],[98,100,82],[76,79,66],[62,64,55]], float)
    DARK, PALE, IRIS = (46, 48, 42), (238, 238, 228), (214, 116, 62)
    LIP_PALE, LIP_DEEP, JAW, JAW_LIP = (212, 208, 184), (126, 120, 98), (240, 238, 226), (170, 164, 142)
if CARP:                                             # olive-bronze back, brassy flank, cream belly
    SKIN_H = [-1.0, -.80, -.55, -.28, .0, .26, .50, .72, .88, 1.0]
    SKIN_C = np.array([[255,244,200],[252,232,160],[240,212,122],[224,192,94],[204,170,78],[178,146,68],[146,120,60],[116,98,52],[92,80,46],[74,66,42]], float)
    DARK, PALE, IRIS = (54, 44, 28), (246, 224, 158), (222, 186, 84)
    LIP_PALE, LIP_DEEP, JAW, JAW_LIP = (244, 188, 128), (178, 112, 72), (252, 226, 164), (236, 168, 112)

def specks(u, v, size, chance, seed=0, grow=0.):
    """Scattered round spots. chance (0..1, may vary over the surface) decides how many are there."""
    a, b = u / size, v / size; hit = np.zeros(np.shape(a))
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            i, j = np.floor(a).astype(int) + di, np.floor(b).astype(int) + dj; r = lambda k: _dice[(i*7 + k*13 + seed) % 64, (j*5 + k*29) % 64]
            d = np.hypot(a - i - .15 - .7*r(0), b - j - .15 - .7*r(1)); hit = np.maximum(hit, np.where(r(3) < chance, 1 - step(.20 + .16*r(2) + grow, .30 + .18*r(2) + grow, d), 0))
    return hit
_dice = np.random.RandomState(5).rand(64, 64)

def bass_flank(col, t, y, hn, hw, body):
    # band: a row of upright smudges, closing up toward the tail
    centre = .17 - .07*step(28, 38, t)
    half = np.interp(t, [14, 24, 32, 38], [.12, .15, .22, .32])
    blob = .5 + .5*np.sin(t*2.35 + 1.1*np.sin(t*.9))
    ragged = (noise(t*3.1 + 4, y*.7) - .5) * .30
    k = (1 - step(half - .05, half + .07, np.abs(hn - centre) + ragged*.70 + (1 - blob)*.13)) * body
    return mix(col, DARK, k * .80)
BARS = [(16.6, .62, .00, .55), (19.4, .70, -.10, .72), (21.7, .52, .02, .50), (23.9, .84, -.34, .95), (26.8, .84, -.38, .95), (29.6, .60, -.12, .75), (32.1, .58, -.16, .75), (34.5, .52, -.20, .70), (36.8, .48, -.24, .65)]
def smallmouth_flank(col, t, y, hn, hw, body):
    # upright bars, two of them long, fading into the back; loose blotches between
    grain = (noise(t*3.3 + 4, y*.9) - .5)
    for c, w, low, k in BARS:
        d = np.abs(t - c + .35*np.sin(y*.8 + c)) + grain*.55; end = np.hypot(np.maximum(d, 0) / w, np.maximum(low + .10 - hn, 0) / .10)
        col = mix(col, DARK, (1 - step(.72, 1.15, end)) * (1 - .62*step(.30, .52, hn)) * k * .82 * body)
    row = (1 - step(.03, .12, np.abs(hn - .20 + .02*np.sin(t)) + (.5 - noise(t*1.7 + 2, 3.5)) * .16 + grain*.10)) * body
    return mix(col, DARK, row * .55)
def wrapped(t, y): return y + np.sign(y) * (wid(t) - half_width(t, y))      # distance round the body, so spots stay round over the back
def rain_flank(col, t, y, hn, hw, body):
    # small round pepper, thick on the back, thinning to nothing under the rose band, all over the tail root
    k = fbm(t*.55 + 5, y*.9) - .5
    col = mix(col, (58, 68, 42), (1 - step(9.5, 14.5, t - 1.5*noise(t*.9, y*1.4))) * step(.34, .64, hn) * .65)             # the dark crown runs out over the shoulder
    col = mix(col, (214, 92, 100), np.exp(-((hn - .05 + .03*np.sin(t*.8) + .10*(noise(t*1.3, y*2) - .5)) / .15)**2) * step(-.12, .22, k) * step(10, 13, t) * (1 - step(31, 38, t)) * .60)     # the band burns brighter in places
    a = t / .62; b = (y + 40) / .56; row = np.floor(b); wink = noise(np.floor(a + .5*(row % 2))*.91 + 3, row*.83)
    col = col * (1 + body * step(-.9, -.5, hn) * (1 - step(.45, .75, hn)) * (wink - .45) * .26)[..., None]                   # scales catching the light
    many = np.interp(hn, [-.72, -.50, -.28, -.08, .12, .26, .42, .60, .9], [.0, .10, .17, .16, .30, .52, .66, .78, .80])
    many = np.maximum(many, np.interp(hn, [-.92, -.60, .9], [.0, .56, .80]) * step(28, 37, t))
    return mix(col, DARK, specks(t*1.42, wrapped(t, y)*1.30 + t*.10, .74, many) * np.interp(hn, [-.5, .0, .35], [.62, .70, .90]))
def trout_flank(col, t, y, hn, hw, body):
    # upright black pepper over back, shoulder and lower flank; the rose band and the belly stay nearly clear
    col = mix(col, (112, 102, 62), (1 - step(10.6, 15.5, t - 1.5*noise(t*.9, y*1.4))) * step(.30, .62, hn) * .8)             # the dark crown runs out over the shoulder
    col = mix(col, (196, 184, 128), step(29, 38, t) * step(-.75, .1, hn) * .72)                      # bands give way to olive gold at the tail root
    col = mix(col, (118, 111, 78), step(37.6, 39.4, t + .5*noise(t*2, y*2)) * .45)
    many = np.interp(hn, [-.88, -.72, -.45, -.24, -.10, .06, .20, .45, .8], [.0, .50, .60, .26, .08, .18, .54, .60, .70])
    many = np.maximum(many, np.interp(hn, [-.92, -.70, .9], [.0, .80, .84]) * step(27, 35, t))            # closing in toward the tail
    return mix(col, DARK, specks(t*1.32, wrapped(t, y)*.86 + t*.12, .76, many) * .88)
def bluegill_flank(col, t, y, hn, hw, body):
    # big scales, each with a bright middle; now and then one flashes blue or violet
    a = t / 1.18; b = (y + 40) / 1.02; row = np.floor(b); r = np.hypot((a + .5*(row % 2)) % 1 - .5, b % 1 - .5); side = 1 - step(.74, .96, np.abs(hn))
    glint = noise(np.floor(a + .5*(row % 2))*.93 + 2, row*.87)
    col = mix(col, (232, 142, 48), np.exp(-(np.hypot((t - 13.5) / 6.5, (hn + .78) / .36))**2) * .85)                                  # copper breast
    # seven upright bars, soft at the edges, each splitting a little toward the belly
    for c, w, k in ((15.4, .95, .62), (18.7, 1.0, .72), (22.0, 1.0, .74), (25.2, .95, .74), (28.2, .85, .70), (31.0, .75, .62), (34.0, .65, .52)):
        d = np.abs(t - c + .3*np.sin(y*.7 + c)); d = np.abs(d - .28*step(.1, -.4, hn)) + (noise(t*2.6 + 4, y*1.1) - .5)*.55
        col = mix(col, DARK, (1 - step(w*.45, w*1.25, d)) * step(-.62, -.30, hn) * k * body)
    col = col * (1 + body*side*(.20*(1 - step(.10, .42, r)) - .22*step(.40, .60, r) + (glint - .5)*.22))[..., None]
    lit = body * side * (1 - step(.12, .44, r)) * step(-.55, -.25, hn)
    col = mix(col, (128, 206, 216), lit * step(.62, .80, glint) * .50); return mix(col, (150, 130, 196), lit * (1 - step(.16, .30, glint)) * .42)
def brown_flank(col, t, y, hn, hw, body):
    # few big black spots ringed with cream, and a line or two of red ones ringed with pale blue
    col = mix(col, (196, 160, 84), step(29, 38, t) * step(-.6, .1, hn) * .45)
    u, v = t*1.0, wrapped(t, y)*.95 + t*.05; many = np.interp(hn, [-.62, -.35, -.05, .2, .5, .9], [.0, .16, .28, .56, .68, .64])
    red = np.interp(hn, [-.62, -.45, -.20, .10, .24, .34], [.0, .30, .46, .46, .20, .0]) * step(12.5, 14, t)
    col = mix(col, (234, 214, 158), specks(u, v, 1.08, many, 5, .12) * .42); col = mix(col, DARK, specks(u, v, 1.08, many, 5, -.02) * .93)
    col = mix(col, (222, 226, 226), specks(u, v, 1.62, red, 40, .07) * .62); return mix(col, (214, 58, 30), specks(u, v, 1.62, red, 40, -.05) * .96)
def eyespot(col, t, y):                              # black, ringed with gold, where the tail begins
    d = np.hypot((t - 41.0) / 1.12, y - 1.15); d = d + (noise(t*2 + 1, y*2) - .5) * .18
    return mix(mix(col, (250, 206, 84), 1 - step(1.42, 1.72, d)), (18, 18, 16), 1 - step(.88, 1.08, d))
def peacock_flank(col, t, y, hn, hw, body):
    # three black bars from the back down, broken pale dashes along the rows, and the eyespot
    row = np.floor((y + 40) / 1.35); dash = specks(t*.78 + row*.37, (y + 40) / 1.35 * 1.0, 1.0, .52, 9)
    col = mix(col, (248, 232, 160), dash * step(-.55, -.25, hn) * (1 - step(.60, .85, hn)) * body * .52)
    for c, w, low, k in ((15.6, 1.12, -.56, .97), (22.2, 1.10, -.52, .97), (28.6, .90, -.34, .95)):
        d = np.abs(t - c + .06*y + .30*np.sin(y*.9 + c)) + (noise(t*3 + 4, y*1.2) - .5) * .75
        col = mix(col, DARK, (1 - step(w*.80, w*1.12, d + 1.3*step(low + .16, low - .10, hn))) * (1 - step(.80, .96, hn)*.6) * k * body)
    return eyespot(col, t, y)
def dorado_flank(col, t, y, hn, hw, body):
    # a dark dash on every scale, so that lines run the length of the fish, and a black stripe that carries on into the tail
    a = t / .80; b = (wrapped(t, y) + 40) / .80; row = np.floor(b); fa, fb = (a + .5*(row % 2)) % 1 - .5, b % 1 - .5; side = body * (1 - step(.80, .98, np.abs(hn)))
    col = col * (1 + side * (.16*(1 - step(.12, .42, np.hypot(fa - .22, fb))) - .10*step(.42, .60, np.hypot(fa, fb))))[..., None]
    col = mix(col, DARK, (1 - step(.18, .36, np.hypot(fa*.80, fb*1.45))) * side * np.interp(hn, [-.80, -.50, 0, .5, .9], [.0, .42, .70, .76, .62]))
    return mix(col, (30, 28, 22), (1 - step(.10 + .14*np.maximum(t - 34.6, 0), .45 + .15*np.maximum(t - 34.6, 0), np.abs(y - .35 + .25*(noise(t*2, y*2) - .5)))) * step(34.6, 36.6, t) * .96)
def mahseer_flank(col, t, y, hn, hw, body):
    # great overlapping scales, grey at the root with a silver rim; from the middle down their centres glow orange
    v = wrapped(t, y); b = (v + 40.25) / 1.36; row = np.floor(b); fb = b % 1 - .5; u = t / 1.52 + .5*(row % 2) + 1.05*fb**2; e = u % 1; i = np.floor(u)
    side = body * step(-.99, -.80, hn); k = noise(i*1.37 + 3, row*.91) - .5
    col = mix(col, (120, 114, 100), (1 - step(.08, .42, e)) * side * np.interp(hn, [-.8, -.4, .1, .6], [.06, .22, .46, .56]))
    col = mix(col, (255, 150, 22), np.exp(-(np.hypot((e - .52) / .34, fb / .46))**2) * side * np.interp(hn, [-.85, -.55, -.10, .20, .45], [.20, .92, .96, .62, .0]) * np.clip(.90 + k*1.0, .3, 1))
    col = mix(col, (252, 246, 226), np.exp(-((e - .84) / .11)**2) * side * np.interp(hn, [-.8, .2, .7, 1], [.50, .62, .52, .30]))
    col = mix(col, (92, 84, 66), np.maximum(step(.92, .98, e), step(.45, .50, np.abs(fb)) * step(.30, .50, e)) * side * .50)
    return col * (1 + side*k*.14)[..., None]
def shingles(t, y, w, h, shift=0.):
    """Rows of overlapping scales that draw together with the body toward the tail. Gives, for each point, the place along its scale
    (0 where it comes out from under the one before, 1 at the free edge), the place across it (-.5 to .5), its height on the fish and a number of its own."""
    deep = top(t) - bot(t); k = .42 + .58*np.clip(deep / DEEPEST, 0, 1); b = (wrapped(t, y) - shift*k) / (h*k) + 40.5; row = np.floor(b); f = b - row - .5
    u = np.interp(t, ALONG, RUN) / w + .5*(row % 2) + 1.9*f**2; i = np.floor(u); y0 = (row - 40)*h*k
    return u - i, f, np.clip(np.where(y0 >= 0, y0 / (top(t) + wid(t)), y0 / (wid(t) - bot(t))), -1, 1), noise(i*1.37 + 3, row*.91)
ALONG = np.linspace(0, 48, 97); _d = top(ALONG) - bot(ALONG); DEEPEST = float(_d[ALONG < 38].max()); RUN = np.concatenate([[0], np.cumsum(.5 / (.50 + .50*np.clip(_d / DEEPEST, 0, 1))[1:])])
def ramp(x, at_, cols): return np.stack([np.interp(x, at_, [c[k] for c in cols]) for k in range(3)], -1)
def aro_flank(col, t, y, hn, hw, body):
    # three rows of great scales, brown-gold inside a broad bright rim; those of the top row reach up into the dark back as pale fingers
    e, f, r, n = shingles(t, y, 1.95, 3.0, 1.6); k = .42 + .58*np.clip((top(t) - bot(t)) / DEEPEST, 0, 1); v = (wrapped(t, y) - 1.6*k) / (3.0*k) + .5      # 1 at the lower edge of the back, falling by 1 a row
    core = ramp(v, [-2, -1.4, -.4, .5, .95], [(236,172,64),(214,146,54),(188,122,50),(168,104,48),(128,74,42)]) * (.94 + .12*n)[..., None]; rim = ramp(v, [-2, -1.2, -.2, .5, .95], [(246,180,66),(250,186,76),(255,196,92),(255,206,108),(255,212,122)])
    s = core * (.80 + .30*step(.0, .55, e))[..., None]; edge = np.maximum(step(.56, .70, e), step(.40, .47, np.abs(f)) * .55 * step(.25, .5, e)); s = mix(s, rim, edge * np.interp(v, [-2, -1.3, -.6], [.25, .60, 1])); s = mix(s, core*.42, step(.90, .97, e) * np.interp(v, [-2, -1.2, 0], [.15, .45, .85]))
    s = mix(s, np.array(SKIN_C[6]), step(.62, .98, v) * (1 - step(.40, .60, e) * (1 - step(.90, .97, e))))                                     # the dark runs down between the fingers
    up = shingles(t, y, 1.95, 1.5, .1); back = mix(col, np.minimum(col*1.35 + 8, 255), step(.60, .74, up[0]) * (1 - step(.88, .96, up[0])) * .40)
    s = np.where((v > 1)[..., None], back, s); return mix(col, s, body * step(-2.0, -1.55, v))
def barra_flank(col, t, y, hn, hw, body):
    # a fine net: pale edges on pewter above, silver flakes below; the lateral line arches over the shoulder
    e, f, r, n = shingles(t, y, 1.12, 1.16); on = body * step(-.98, -.80, hn)
    s = col * (.74 + .14*n + .24*step(.0, .6, e))[..., None]; q = e
    s = mix(s, np.minimum(col*1.04 + 50, 255), step(.52, .70, q) * np.interp(r, [-.6, 0, .4, .8], [.60, .75, .62, .42])); s = mix(s, col*.50, step(.88, .96, q) * np.interp(r, [-.7, -.2, .5], [.25, .55, .70]))
    s = mix(s, (236, 208, 128), np.exp(-(np.hypot((t - 27) / 12, (hn + .55) / .30))**2) * .26); col = mix(col, s, on)
    line = np.interp(t, [12, 16, 21, 27, 31, 39], [3.6, 4.1, 3.7, 2.2, 1.0, .3]); return mix(col, (238, 232, 200), np.exp(-((y - line) / .15)**2) * body * (.45 + .4*step(.2, .6, np.sin(t*5.6))) * .75)
def carp_flank(col, t, y, hn, hw, body):
    # brassy scales, each with a dark patch where it slips out from under the last
    e, f, r, n = shingles(t, y, 1.42, 1.42); on = body * step(-.97, -.78, hn); q = e
    s = col * (.92 + .20*n)[..., None]; s = mix(s, np.minimum(col*1.10 + 26, 255), step(.44, .66, e) * (1 - step(.30, .46, np.abs(f))) * .75)
    s = mix(s, np.array(DARK), (1 - step(.14, .44, e + .30*np.abs(f))) * np.interp(r, [-.75, -.35, .1, .6], [.10, .48, .72, .62])); s = mix(s, col*.55, step(.90, .985, q) * .60)
    return mix(mix(col, s, on), (244, 176, 62), step(30, 38, t) * (1 - step(-.55, -.05, hn)) * .42)
FLANK = carp_flank if CARP else barra_flank if BARRA else aro_flank if ARO else peacock_flank if PEA else dorado_flank if DOR else mahseer_flank if MAH else brown_flank if BROWN else rain_flank if RAIN else bluegill_flank if GILL else trout_flank if TROUT else smallmouth_flank if SMALL else bass_flank

def rain_head(col, t, y, head):
    # green crown peppered with small spots, silver cheek, a rose gill cover in line with the band
    head = 1 - step(9.2, 11.0, t); lid = 1.30 + .06*(t - 4) - .75*(1 - step(1.2, 3.4, t)); k = fbm(t*1.3 + 1, y*1.3) - .5
    col = mix(col, (214, 216, 208), head * (1 - step(lid - .5, lid + .6, y)) * .90)
    col = mix(col, (84, 96, 58), head * step(lid - .6, lid + .7, y) * .92); col = mix(col, (60, 70, 44), head * step(lid + .7, lid + 2.4, y) * .7)
    col = mix(col, (98, 104, 72), (1 - step(.8, 2.6, t)) * step(-.7, .1, y) * .80)
    col = mix(col, (220, 120, 122), np.exp(-(np.hypot((t - 9.0) / 2.5, (y + .55 + k*1.4) / 1.9))**2.6) * .82)
    col = mix(col, (172, 170, 148), np.exp(-(np.hypot((t - 6.2) / 1.5, (y + 1.6) / .9))**2) * .45)
    return mix(col, DARK, specks(t*1.30, wrapped(t, y)*1.30, .74, np.interp(y - lid, [-1.6, -.4, .5, 2.5], [.0, .20, .66, .78]) * step(.8, 2.4, t), 3) * head * .90)
def trout_head(col, t, y, head):
    # dark olive crown with round spots, silver cheek, rose gill cover, olive smudge under it
    head = 1 - step(9.6, 11.6, t)
    lid = 1.05 + .10*(t - 4) - .55*(1 - step(1.5, 4, t))                                          # lower edge of the crown
    col = mix(col, (206, 203, 188), head * (1 - step(lid - .5, lid + .7, y)) * .85)
    col = mix(col, (104, 95, 58), head * step(lid - .5, lid + .8, y) * .92)
    col = mix(col, (112, 98, 66), (1 - step(1.0, 2.9, t)) * step(-1.1, -.3, y) * .85)
    col = mix(col, (222, 150, 138), np.exp(-(np.hypot((t - 9.3) / 2.1, (y + 1.25) / 1.7))**4) * .74)
    col = mix(col, (150, 142, 108), np.exp(-(np.hypot((t - 7.3) / 1.6, (y + 3.1) / .7))**2) * .55)
    many = np.interp(y - lid, [-.9, .1, .8, 3], [.0, .34, .74, .80]) * step(.6, 2, t)
    return mix(col, DARK, specks(t*1.05, wrapped(t, y)*1.05, .70, many, 3) * head * .90)

def bluegill_head(col, t, y, head):
    # dark olive crown, bronze cheek with a violet sheen, sky-blue lines low on the cheek, orange throat
    hn = np.where(y >= 0, y / np.maximum(top(t), .3), y / -bot(t)); k = fbm(t*.9 + 2, y*.9)
    col = mix(col, (52, 62, 46), head * step(.10, .55, hn) * .85)
    col = mix(col, (124, 128, 92), head * step(-.62, -.30, hn) * (1 - step(.10, .45, hn)) * .80)
    col = mix(col, (128, 112, 142), head * np.exp(-(np.hypot((t - 9.0) / 2.6, (y + .4) / 2.4))**2) * step(.35, .65, k) * .60)
    col = mix(col, (72, 78, 58), head * (1 - step(1.0, 4.2, t)) * step(-.75, -.1, hn) * .75)
    col = mix(col, (226, 158, 62), head * (1 - step(-.72, -.45, hn)) * step(2, 4, t) * .80)
    for c in (-3.2, -4.5):                                                                         # the blue lines sweep back and up from the chin
        d = np.abs(y - (c + .18*(t - 7) + .10*np.sin(t*1.9))); col = mix(col, (96, 170, 206), head * (1 - step(.16, .50, d)) * step(3.6, 5, t) * .78)
    return col * (1 + (noise(t*2.6, y*2.6) - .5) * .20 * head)[..., None]

def side_of(t, y): return np.where(y >= 0, y / np.maximum(top(t), .3), y / -bot(t))
def brown_head(col, t, y, head):
    # brown crown, buttery cheek and gill cover, a few dark spots that stop short of the jaw
    head = 1 - step(9.8, 11.6, t); hn = side_of(t, y); k = fbm(t*1.1 + 3, y*1.1) - .5
    col = mix(col, (226, 192, 104), head * (1 - step(-.05, .40, hn + k*.3)) * .72)
    col = mix(col, (92, 74, 44), head * step(.18, .62, hn + k*.3) * .86)
    col = mix(col, (112, 90, 52), (1 - step(1.4, 3.6, t)) * step(-.75, -.2, hn) * .75)
    col = mix(col, (178, 150, 92), np.exp(-(np.hypot((t - 8.0) / 1.5, (y + 2.9) / .7))**2) * .55)
    many = np.interp(hn, [-.45, -.15, .15, .5], [.0, .34, .50, .55]) * step(4.4, 6, t)
    col = mix(col, (236, 212, 146), specks(t*.95, y*.95, 1.25, many, 17, .13) * head * .5); return mix(col, DARK, specks(t*.95, y*.95, 1.25, many, 17) * head * .92)
def peacock_head(col, t, y, head):
    # olive crown, gold cheek, orange throat, and the broken black marks behind the eye
    hn = side_of(t, y); k = fbm(t*.9 + 2, y*.9) - .5
    col = mix(col, (112, 116, 54), head * step(.30, .66, hn + k*.4) * .70); col = mix(col, (240, 208, 92), head * (1 - step(-.05, .38, hn)) * .70)
    col = mix(col, (255, 140, 50), head * (1 - step(-.62, -.24, hn)) * .82); col = mix(col, (138, 134, 64), head * (1 - step(1.4, 4.4, t)) * step(-.70, -.10, hn) * .70)
    ragged = (fbm(t*1.8 + 5, y*1.8) - .5) * 1.25
    for ct, cy, rt, ry in ((7.7, 1.75, 1.0, .52), (9.2, 2.1, 1.0, .62), (10.4, 1.35, .72, .72), (8.6, .55, .62, .42), (10.7, 2.8, .60, .45), (9.6, -.3, .40, .35)):
        col = mix(col, DARK, (1 - step(.62, 1.05, np.hypot((t - ct) / rt, (y - cy) / ry) + ragged)) * .95)
    return col * (1 + (noise(t*2.6, y*2.6) - .5) * .16 * head)[..., None]
def dorado_head(col, t, y, head):
    # olive-grey crown down to the eye, bare gold below it: an orange cheek plate, a streaked gill cover, a dark-edged mouth
    k = fbm(t*.8 + 6, y*.8) - .5; lid = .95 + .235*t + .5*step(6, 9, t) + k*.5; hn = side_of(t, y)
    col = mix(col, (255, 202, 62), head * (1 - step(lid - .4, lid + .5, y)) * .85)
    col = mix(col, (255, 186, 74), head * (1 - step(-.72, -.40, hn)) * .65)
    d = np.maximum(np.hypot((t - 6.9) / 2.5, (y + 1.5) / 2.3), (3.3 - t - y*.55) / 1.6) + k*.7; a = np.arctan2(y - .6, t - 4.4)
    col = mix(col, (255, 150, 34), head * (1 - step(.45, 1.15, d)) * .80)
    col = mix(col, (206, 112, 28), head * step(.50, .95, np.sin(a*13 + k*3)) * (1 - step(.60, 1.05, d)) * step(1.4, 2.6, np.hypot(t - 4.4, y - .6)) * .42)
    b = np.arctan2(y - 1.4, t - 7.6); col = mix(col, (214, 146, 42), head * step(.45, .95, np.sin(b*15)) * step(8.9, 9.6, t) * (1 - step(lid - .6, lid, y)) * .42)                             # rays on the gill cover
    col = mix(col, (98, 92, 54), head * step(lid - .35, lid + .45, y) * (.90 - .55*step(6.5, 10, t)))
    col = mix(col, (74, 62, 34), head * np.exp(-((y - lid + .1) / .20)**2) * step(4.8, 5.6, t) * (1 - step(8.8, 10.2, t)) * .65)                         # smudge from the eye back
    col = mix(col, (40, 34, 24), (1 - step(.20, .40, np.hypot(t - 2.25, (y - .95)*1.2))) * .9)                                                             # nostril
    col = mix(col, (124, 72, 26), head * (1 - step(.10, .42, np.abs(y - mouth(np.minimum(t, 6.3)) - .22))) * (1 - step(5.4, 6.2, t)) * .75)
    return col * (1 + (noise(t*2.4, y*2.4) - .5) * .16 * head)[..., None]
def mahseer_head(col, t, y, head):
    # bare silver-grey, darker on the crown, brightest on the gill cover
    hn = side_of(t, y); k = fbm(t*.9 + 4, y*.9) - .5
    col = mix(col, (236, 220, 172), head * (1 - step(.05, .40, hn + k*.3)) * .85); col = mix(col, (146, 136, 112), head * step(.12, .58, hn + k*.4) * .85)
    col = mix(col, (246, 240, 220), head * np.exp(-(np.hypot((t - 9.0) / 1.7, (y + .5) / 2.1))**4) * .70); col = mix(col, (250, 206, 96), head * np.exp(-(np.hypot((t - 6.6) / 3.0, (y + 2.4) / 1.3))**2) * .70)
    col = mix(col, (150, 136, 110), head * (1 - step(1.2, 3.8, t)) * step(-.5, 0, hn) * .70); col = mix(col, (84, 78, 66), (1 - step(.22, .42, np.hypot(t - 2.7, y - .62))) * .75)                   # nostril
    return col * (1 + (noise(t*2.4, y*2.4) - .5) * .14 * head)[..., None]
def spot(t, y, a, b, r0=.20, r1=.40): return 1 - step(r0, r1, np.hypot(t - a, y - b))
def aro_head(col, t, y, head):
    # polished: the dark of the back runs on over the crown to the lip, everything below it burnished gold in broad plates
    hn = side_of(t, y); k = fbm(t*.8 + 6, y*.8) - .5; w = y + AXIS(t); lid = np.interp(t, [0, 1.5, 4.2, 6, 9, 12], [3.95, 3.75, 3.80, 3.55, 3.15, 3.0]); up = step(-.30, .30, w - lid + k*.25)
    col = mix(col, (224, 168, 50), head * (1 - up) * .94); col = mix(col, (250, 208, 110), head * (1 - step(-.78, -.30, hn + k*.2)) * .55); col = mix(col, (62, 38, 30), head * up * .95)
    col = mix(col, (252, 204, 84), head * (1 - up) * np.exp(-(np.hypot((t - 8.3) / 1.2, (w - .2) / 2.5))**4) * .75)                       # sheen on the gill cover
    col = mix(col, (250, 208, 78), head * (1 - up) * np.exp(-(np.hypot((t - 6.1) / .95, (w - .9) / 1.9))**4) * .65); col = mix(col, (156, 98, 36), head * (1 - up) * np.exp(-((t - 5.35 + .10*(w - 1)) / .17)**2) * step(-2.2, -1.6, w) * .45)
    return mix(mix(col, (30, 16, 14), spot(t, w, 1.35, 3.72, .15, .30) * .9), (30, 16, 14), spot(t, w, 2.1, 3.80, .14, .28) * .8)         # nostrils
def barra_head(col, t, y, head):
    # smooth and dark over the dished brow, small scales on the cheek, a pale ridge along the cheekbone
    hn = side_of(t, y); k = fbm(t*.9 + 4, y*.9) - .5; w = y + AXIS(t)
    col = mix(col, (226, 224, 206), head * (1 - step(-.10, .28, hn + k*.3)) * .80); col = mix(col, (92, 92, 72), head * step(.22, .66, hn + k*.3) * .85); col = mix(col, (150, 146, 118), head * np.exp(-((hn - .28) / .16)**2) * .5)
    e, f, r, n = shingles(t, y, .84, .86); q = np.maximum(e, np.abs(f)*1.5); cheek = head * np.exp(-(np.hypot((t - 7.2) / 2.0, (w + .6) / 2.2))**4)
    col = mix(col, np.minimum(col + 34, 255), step(.55, .75, q) * cheek * .8); col = mix(col, col*.62, step(.88, .98, q) * cheek * .7)
    col = mix(col, (248, 246, 232), head * np.exp(-(np.hypot((t - 10.9) / 1.3, (w + .4) / 2.4))**4) * .55); col = mix(col, (206, 186, 116), head * np.exp(-(np.hypot((t - 10.8) / 1.2, (w - 2.0) / 1.1))**2) * .45)
    col = mix(col, (78, 78, 62), head * (1 - step(1.0, 3.6, t)) * step(-.35, .15, hn) * .65); return mix(mix(col, (40, 40, 34), spot(t, w, 1.9, -.55, .14, .30) * .85), (40, 40, 34), spot(t, w, 2.45, -.30, .12, .26) * .8)
def carp_head(col, t, y, head):
    # bare and leathery: olive crown, brass cheek and gill cover with faint ridges
    hn = side_of(t, y); k = fbm(t*.9 + 4, y*.9) - .5; w = y + AXIS(t)
    col = mix(col, (232, 196, 98), head * (1 - step(-.05, .40, hn + k*.3)) * .75); col = mix(col, (255, 234, 172), head * (1 - step(-.80, -.42, hn + k*.2)) * .75)
    col = mix(col, (104, 92, 54), head * step(.26, .70, hn + k*.35) * .82); col = mix(col, (246, 212, 112), head * np.exp(-(np.hypot((t - 9.2) / 1.4, (w + 1.2) / 2.4))**4) * .60)
    b = np.arctan2(w - 1.8, t - 7.0); col = mix(col, (176, 138, 66), head * step(.62, .96, np.sin(b*17)) * step(8.7, 9.4, t) * (1 - step(1.0, 2.4, w)) * .38)
    col = mix(col, (150, 122, 66), head * (1 - step(1.0, 3.4, t)) * step(-.30, .15, hn) * .60); col = mix(col, (238, 170, 112), head * (1 - step(1.2, 2.9, t)) * (1 - step(-.55, -.10, hn)) * .60)
    return mix(col, (52, 42, 26), spot(t, w, 2.3, .02, .20, .38) * .9)
HEAD = carp_head if CARP else barra_head if BARRA else aro_head if ARO else peacock_head if PEA else dorado_head if DOR else mahseer_head if MAH else brown_head if BROWN else rain_head if RAIN else bluegill_head if GILL else trout_head
CREASE = ((150, 152, 112), (128, 142, 112), .55) if GILL else ((206, 208, 194), (188, 193, 180), .35 if TROUT else .55)     # light beside the seams of the gill cover
if BROWN or NEW: CREASE = ((246, 222, 150), (236, 208, 130), .40)
if ARO: CREASE = ((255, 226, 130), (255, 214, 104), .50)
if BARRA: CREASE = ((250, 248, 236), (236, 234, 216), .45)

def skin(part):
    def paint(P):
        t, y = ty(P); x = np.abs(P[...,0])
        hn = np.clip(np.where(y >= 0, y / np.maximum(top(t), .3), y / -bot(t)), -1, 1)
        body = step(13.4*HL, (16.0 if DOR else 15.0)*HL, t)
        hw = hn + (fbm(t*.6, y*.5) - .5) * .13
        col = np.stack([np.interp(hw, SKIN_H, SKIN_C[:,k]) for k in range(3)], -1)
        ok = np.ones(t.shape, bool)
        up = step(-.35, .15, hn)
        # short upright flecks, the way the flank looks in life
        col = col * (1 + (noise(t*3.3, y*.8) - .5) * (.10 + (.12 if TROUT or NEW else .26)*up) + (noise(t*1.1 + 9, y*.6) - .5) * .14*up)[..., None]
        if BLACK: col = mix(col, SKIN_C[6]*.94 if SMALL else (92, 116, 84), step(.55, .75, fbm(t*.4 + 3, y*.5)) * step(.1, .3, hn) * .30)
        # scales, faint
        a = t / .62; b = (y + 40) / .56; row = np.floor(b)
        r = np.hypot((a + .5*(row % 2)) % 1 - .5, b % 1 - .5)
        if not DOR and not MAH and not PHOTO: col = col * (1 + body * (.06*(1 - step(.1, .4, r)) - .10*step(.40, .62, r)))[..., None]
        col = FLANK(col, t, y, hn, hw, body)
        # lateral line
        if not NEW: col = mix(col, (150, 160, 142), np.exp(-((hn - (.09 if TROUT else .40)) / .022)**2) * body * (.30 if TROUT else .42))
        # dark tail root
        if BLACK: col = mix(col, DARK, step(37.4, 39.5, t) * (1 - step(.45, .8, np.abs(hn - .1))) * .45)

        if part in ('head', 'gill', 'under'):
            head = 1 - body
            cheek = head * (1 - step(-.05, .18, hn))
            if BLACK: col = mix(col, PALE, cheek * .55)
            snout = 1 - step(3.2, 6.2, t)
            col = mix(col, (104, 114, 108), snout * step(-.7, -.2, hn) * (1 - step(.45, .8, hn)) * .75) if BLACK else HEAD(col, t, y, head)
            grain = fbm(t*1.5 + 2, y*1.5) - .5
            blots, bars = ((8.0, 2.35, 1.7, 1.05), (11.2, 2.0, 1.75, 1.15), (13.6, 1.75, 1.0, .85)), (((5.4, .75), (10.6, -2.4), .40), ((.7, .35), (4.0, 1.1), .24))
            if SMALL: blots, bars = ((12.4, 2.3, 1.0, .7),), (((5.2, 1.5), (11.8, 1.6), .30), ((5.2, .8), (11.4, -1.5), .34), ((4.7, .3), (8.8, -3.7), .32), ((.7, .35), (3.6, 1.0), .22))   # three stripes fanning back from the eye
            if not BLACK: blots = bars = ()
            for ct, cy, rt, ry in blots:                                                             # behind the eye
                d = np.hypot((t - ct) / rt, (y - cy) / ry) + grain * 1.1
                col = mix(col, DARK, (1 - step(.55, 1.12, d)) * head * .74)
            for (t0, y0), (t1, y1), w in bars:                                                       # cheek; snout to eye
                k = np.clip(((t - t0)*(t1 - t0) + (y - y0)*(y1 - y0)) / ((t1 - t0)**2 + (y1 - y0)**2), 0, 1)
                d = np.hypot(t - t0 - k*(t1 - t0), y - y0 - k*(y1 - y0))
                col = mix(col, DARK, (1 - step(w*.55, w*1.35, d + grain*.5)) * .78)
            if part == 'head': ok = ~((t < MOUTH_END) & (y < mouth(t) - .10))
        if part == 'gill':
            te = gill_edge(y); v = y / HD
            crease = (10.4 + .85*np.sin(np.clip((v + 6.2) / 8.6, 0, 1) * math.pi)) * HL           # preopercle
            if TROUT: crease = crease + (.75 if BROWN else .35)
            if ARO: crease = 7.0 + .40*np.sin(np.clip((y + 4.6) / 8.0, 0, 1) * math.pi)
            if CARP: crease = 7.7 + .70*np.sin(np.clip((y + 5.6) / 8.6, 0, 1) * math.pi)
            if GILL: crease = 9.1 + .55*np.sin(np.clip((y + 6.2) / 9, 0, 1) * math.pi)
            col = mix(col, CREASE[0], np.exp(-((t - crease + .34) / .26)**2) * step(-6.4, -5.2, v) * (1 - step(1.8, 2.8, v)) * .55)
            col = mix(col, (66, 74, 64), np.exp(-((t - crease) / .15)**2) * step(-6.4, -5.2, v) * (1 - step(1.8, 2.8, v)) * (.45 if TROUT else .75))
            col = mix(col, CREASE[1], np.exp(-((t - te + .75) / .34)**2) * CREASE[2])
            col = mix(col, (52, 59, 50), step(-.34, -.05, t - te) * .70)
            if GILL: col = mix(col, (14, 18, 22), step(10.9, 11.4, t) * (1 - step(1.05, 1.45, np.abs(y - 1.75))))                      # the black ear flap
            elif BLACK: col = mix(col, (24, 29, 24), (1 - step(.45, 1.0, np.hypot(t - te + .75, (y - 1.75) * 1.0))) * .85)
            ok = (t < te) & (t > GILL0)
        if part == 'under':                                                 # gills, beneath the cover
            comb = .5 + .5*np.sin((t + y*.10) * 8)
            red = np.stack([128 + 58*comb, 20 + 18*comb, 22 + 16*comb], -1)
            hidden = (t < (np.minimum(gill_edge(y), 11.4) if GILL else gill_edge(y)) - .55) & (y > -6.75*HD) & (y < 3.6*HD)
            col = np.where(hidden[..., None], red, col)
        if part == 'jaw':
            col = mix(col, JAW, .75 if TROUT or NEW else .55)
            lip = y - mouth(np.minimum(t, MOUTH_END + .5))
            col = mix(col, JAW_LIP, (1 - step(.25, .95, -lip)) * .70)
            col = mix(col, (92, 100, 92), step(.52, .68, fbm(t*1.8 + 3, y*1.8 + x*1.2)) * step(-.95, -.4, hn) * (.12 if TROUT or NEW else .40))
            ok = lip < .12
        if CARP: col = col * np.array([.86, .70, .60]) * (1 + .20*(1 - step(-1.0, -.45, side_of(t, y))))[..., None]        # a deep warm brown, lighter only underneath
        return rgba(np.clip(col, 0, 255), ok)
    return paint

def gill_edge(y):
    if ARO: d = y + .1; return 10.05 - np.where(d > 0, .16, .095) * d**2
    if BARRA: d = y - .4; return 12.75 - np.where(d > 0, .13, .085) * d**2 + .35*np.exp(-((y - .4) / .8)**2)
    if CARP: d = y + .3; return 11.15 - np.where(d > 0, .115, .090) * d**2
    if GILL: return 11.15 - .035*(y + .6)**2 + 1.75*np.clip(1 - (np.abs(y - 1.75) / 1.35)**2.6, 0, 1)
    if BROWN: d = y + 1.2; return 11.75 - np.where(d > 0, .19, .30) * d**2
    if PEA: d = y - 1.2; return 12.5 - np.where(d > 0, .19, .060) * d**2
    if DOR: d = y + .4; return 10.45 - np.where(d > 0, .145, .11) * d**2
    if MAH: d = y - .2; return 11.2 - np.where(d > 0, .21, .22) * d**2
    if RAIN: d = y + .9; return 10.75 - np.where(d > 0, .17, .20) * d**2
    if TROUT: d = y + 1.2; return 11.5 - np.where(d > 0, .20, .30) * d**2
    d = y / HD - 1.75
    return np.where(d > 0, 14.95 - .17*d**2, 14.95 - .030*d**2 - .085*np.abs(d)) * HL

# upper lip bone: a broad leaf lying along the mouth, round at the back
LIP_D = unit(LIP_B - LIP_A); LIP_L = np.linalg.norm(LIP_B - LIP_A); LIP_N = np.array([-LIP_D[1], LIP_D[0]])
def leaf(P):
    t, y = ty(P); s = (t - LIP_A[0])*LIP_D[0] + (y - LIP_A[1])*LIP_D[1]; v = (t - LIP_A[0])*LIP_N[0] + (y - LIP_A[1])*LIP_N[1]
    return s / LIP_L, v
def maxilla(P):
    s, v = leaf(P); v = v / LIP_W
    hi = np.interp(s, [-.02, .1, .45, .8, .93, 1.0], [.18, .40, .72, 1.10, .98, .35])
    lo = np.interp(s, [-.02, .1, .45, .8, .93, 1.0], [-.22, -.34, -.52, -.78, -.70, -.2])
    k = (v - lo) / (hi - lo)
    col = mix(solid(s.shape, LIP_PALE), LIP_DEEP, step(.15, .85, k))
    col = col * (1 + (noise(s*22, v*2) - .5) * .20)[..., None]
    col = mix(col, (66, 74, 70), np.exp(-((k - .60) / .07)**2) * step(.12, .3, s) * .55)         # seam along the leaf
    col = mix(col, (52, 60, 54), step(.86, .98, k) * .75)
    col = mix(col, (206, 210, 202) if not NEW and not BROWN else np.minimum(np.array(LIP_PALE) + 22, 255), (1 - step(.0, .16, k)) * .55)
    return rgba(col, (v < hi) & (v > lo) & (s > -.02) & (s < 1.0))
FOLD = ((228, 164, 84), (160, 100, 44)) if ARO else ((200, 202, 190), (140, 144, 132)) if BARRA else ((226, 172, 114), (166, 116, 70)) if CARP else ((150, 156, 150), (104, 112, 106))
def cheek_skin(P):
    """Fold behind the upper lip. Lies inside the head until the lip swings forward."""
    t, y = ty(P); a, b = t - LIP_A[0], y - LIP_A[1]; r = np.hypot(a, b)
    ang = np.degrees(np.arctan2(b, a)) - math.degrees(math.atan2(LIP_D[1], LIP_D[0]))
    col = mix(solid(t.shape, FOLD[0]), FOLD[1], step(10, 40, ang))
    col = col * (1 + .09*np.sin(ang*.9))[..., None]
    return rgba(col, (ang > -6) & (ang < 41) & (r < LIP_L*(.97 - .0016*np.maximum(ang, 0))) & (r > .5))

def eye(c, fw, up, r):
    def f(P):
        a, b = (P - c) @ fw, (P - c) @ up; d = np.hypot(a, b) / r; th = np.arctan2(b, a)
        col = solid(d.shape, (40, 44, 34))
        iris = np.stack([c0 + w*np.sin(th*5) for c0, w in zip(IRIS, (22, 20, 16))], -1)
        col = np.where((d < .90)[..., None], iris, col)
        col = np.where(((d < .60) & (d > .52))[..., None], (120, 98, 48), col)
        col = np.where((d < .52)[..., None], (12, 13, 13), col)
        col = np.where((np.hypot(a + .26*r, b - .28*r) < .17*r)[..., None], (240, 245, 240), col)
        return rgba(col, d < 1)
    return f

# mouth lining
def palate(P):
    t, y = ty(P); s = np.clip(t / (MOUTH_END + .1), 0, 1); x = P[...,0]
    col = mix(solid(t.shape, (238, 234, 226)), (206, 184, 174), step(.45, .95, s))
    if NEW or BROWN: col = mix(solid(t.shape, np.array(LIP_DEEP)*.8), (206, 172, 160), step(.02, .30, s))
    arch = (np.abs(x) > .45) & (np.abs(x) < half_width(t, mouth(t)) * .72) & (s > .36) & (s < .86)
    stripe = np.sin((s*LIP_L + np.abs(x)*.55) * 6.4) > .15
    col = np.where((arch & stripe)[..., None], (176, 24, 26), col)                               # gill arches
    col = mix(col, (70, 18, 20), (1 - step(.25, .55, np.abs(x) / 2.0)) * step(.52, .66, s) * (1 - step(.92, 1, s)))
    return rgba(col, np.abs(x) < half_width(t, mouth(t)) * .95)
def jaw_floor(P):
    t, y = ty(P); s = np.clip(t / (MOUTH_END + .1), 0, 1); x = np.abs(P[...,0]); w = half_width(t, mouth(t))
    col = mix(solid(t.shape, (176, 172, 164)), (112, 106, 102), step(.2, .9, s))
    if NEW or BROWN: col = mix(solid(t.shape, np.array(LIP_DEEP)*.9), (118, 100, 94), step(.05, .8, s))
    col = mix(col, (160, 128, 120), (1 - step(.7, 1.2, x)) * step(.28, .42, s) * .8)              # tongue
    col = mix(col, (128, 134, 130), step(.72, .92, x / w) * .7)
    return rgba(col, x < w * .84)

# fins -------------------------------------------------------------------
FIN, RAY, FIN_PALE = (150, 159, 140), (92, 102, 88), (198, 203, 184)
if SMALL: FIN, RAY, FIN_PALE = (156, 134, 88), (96, 78, 48), (206, 190, 146)
if TROUT: FIN, RAY, FIN_PALE = (194, 189, 152), (110, 104, 76), (222, 220, 200)
if GILL: FIN, RAY, FIN_PALE = (112, 122, 96), (56, 64, 54), (172, 176, 146)
if RAIN: FIN, RAY, FIN_PALE = (150, 154, 122), (84, 86, 64), (204, 206, 186)
if BROWN: FIN, RAY, FIN_PALE = (176, 142, 76), (104, 80, 44), (222, 196, 128)
if PEA: FIN, RAY, FIN_PALE = (120, 134, 112), (70, 82, 72), (176, 190, 168)
if DOR: FIN, RAY, FIN_PALE = (250, 156, 38), (186, 100, 24), (255, 196, 78)
if MAH: FIN, RAY, FIN_PALE = (255, 200, 56), (204, 148, 44), (255, 230, 130)
if ARO: FIN, RAY, FIN_PALE = (236, 104, 40), (150, 52, 24), (250, 140, 56)
if BARRA: FIN, RAY, FIN_PALE = (112, 110, 90), (62, 62, 52), (176, 170, 132)
if CARP: FIN, RAY, FIN_PALE = (118, 92, 56), (66, 50, 32), (164, 130, 80)
def rays(col, k, depth=.75, w=.55):
    f = np.abs((k % 1) - .5) * 2
    return mix(col, RAY, step(w, 1.05, f) * depth)
def inside(t, y, poly):
    """Even-odd test against an outline."""
    ok = np.zeros(t.shape, bool); n = len(poly)
    for i in range(n):
        (x0, y0), (x1, y1) = poly[i], poly[(i+1) % n]
        if y0 == y1: continue
        hit = ((y0 > y) != (y1 > y)) & (t < (x1 - x0) * (y - y0) / (y1 - y0) + x0); ok ^= hit
    return ok
DORSAL = [(16.5,5),(16.7,8.0),(18.3,10.6),(20.0,11.15),(22.3,11.0),(24.4,9.9),(24.75,8.0),(24.75,5)]
SOFT = [(24.9,5),(25.0,7.6),(26.4,9.2),(28.2,10.35),(30.6,10.25),(32.9,9.45),(34.6,7.9),(35.3,6.35),(34.4,5.0),(33.5,3.6),(33.0,2.4),(26,2.4)]
ANAL = [(28.2,-4),(28.4,-6.6),(30.2,-8.2),(31.9,-8.95),(33.7,-7.95),(34.7,-6.4),(35.0,-5.2),(34.1,-3.9),(33.4,-2.6),(33.0,-1.4),(29,-1.4)]
CAUDAL = [(38.2,-2.0),(39.2,-2.75),(41.8,-3.9),(44.8,-5.2),(47.5,-6.05),(48.0,-5.9),(47.7,-3.9),(46.7,-1.5),(45.9,.45),
          (46.7,2.4),(47.6,4.8),(47.9,6.8),(47.4,7.0),(44.6,6.1),(41.6,4.7),(39.2,3.5),(38.2,2.9)]
if TROUT:
    SOFT = [(20.3,4.6),(20.4,6.2),(22.3,8.5),(24.0,10.5),(25.1,10.75),(25.8,9.1),(27.2,7.2),(29.0,5.75),(28.0,5.0),(27.8,3.8)]
    ADIPOSE = [(32.7,3.0),(32.9,3.9),(34.6,4.15),(35.6,4.55),(36.7,4.5),(37.3,3.85),(37.0,3.1),(36.2,2.3)]
    ANAL = [(30.7,-2.6),(30.7,-3.7),(32.2,-5.1),(34.1,-6.0),(36.0,-6.4),(36.45,-4.2),(36.75,-1.9),(36.6,-1.0)]
    CAUDAL = [(38.2,-1.3),(40.3,-1.9),(41.6,-2.5),(43.5,-3.8),(45.4,-4.95),(47.7,-5.6),(47.5,-3.4),(47.1,-1.5),(46.9,.15),(47.0,1.4),(47.5,3.9),(47.9,6.0),(45.4,5.6),(43.5,4.75),(41.6,3.55),(39.8,2.7),(38.2,2.2)]
if RAIN:                                             # a short dorsal, a full tail only a little forked, everything rounded at the tips
    SOFT = [(19.6,4.6),(19.7,6.1),(21.0,7.9),(22.4,9.5),(23.5,10.15),(24.3,10.0),(25.4,8.9),(26.8,7.3),(28.1,5.95),(27.6,4.9),(27.3,3.9)]
    ADIPOSE = [(32.9,3.0),(33.2,3.9),(34.4,4.35),(35.5,4.65),(36.3,4.45),(36.6,3.85),(36.3,3.1),(35.6,2.3)]
    ANAL = [(29.6,-2.9),(29.7,-4.2),(31.0,-5.6),(32.6,-6.75),(33.8,-7.1),(34.6,-6.5),(35.1,-4.9),(35.7,-2.7),(35.4,-1.3)]
    CAUDAL = [(38.2,-1.5),(40.0,-2.15),(41.8,-3.2),(43.8,-4.4),(45.8,-5.2),(47.1,-5.15),(47.5,-4.3),(47.1,-2.6),(46.4,-.8),(46.2,.35),(46.4,1.5),(47.1,3.4),(47.6,5.1),(47.2,6.0),(45.8,6.0),(43.8,5.2),(41.8,4.0),(40.0,2.95),(38.2,2.3)]
if GILL:
    DORSAL = [(13.6,7),(13.9,11.0),(15.2,13.2),(17.3,14.3),(20.0,14.3),(22.6,13.3),(24.2,12.1),(24.2,5)]
    SOFT = [(24.2,5),(24.2,12.1),(25.4,13.0),(27.4,13.3),(29.6,12.5),(31.8,10.6),(33.6,8.2),(34.4,6.4),(33.6,4.9),(32.9,2.6),(26,2.6)]
    ANAL = [(23.2,-4),(23.4,-9.0),(24.8,-10.9),(26.9,-12.2),(29.2,-11.9),(31.4,-10.0),(33.0,-7.6),(33.6,-5.8),(32.8,-4.2),(32.2,-2),(25,-2)]
    CAUDAL = [(38.2,-2.0),(39.4,-2.7),(42,-4.7),(45,-6.7),(47.3,-7.9),(48,-7.6),(47.7,-5.2),(46.8,-2.1),(46.3,.3),(46.8,2.7),(47.7,5.9),(48,8.3),(47.3,8.6),(45,7.3),(42,5.2),(39.4,3.2),(38.2,2.6)]
if PEA:                                              # low spiny fin running down to nothing, then a round soft one
    DORSAL = [(13.2,4),(13.4,7.0),(14.2,9.0),(14.9,10.1),(16,10.4),(17.1,9.7),(18.6,9.4),(20.5,8.8),(23,8.0),(25.2,7.2),(25.2,4)]
    SOFT = [(25.2,4),(25.3,6.6),(26.3,7.8),(27.8,8.7),(29.4,9.8),(30.6,10.0),(32.1,9.95),(33.8,9.35),(34.8,8.3),(35.5,7.0),(35.8,5.8),(35.5,5.0),(34.6,4.3),(33.4,3.6),(32.8,2.4),(26,2.4)]
    ANAL = [(28.0,-4.4),(28.3,-5.7),(29.7,-7.1),(31.0,-8.1),(32.2,-8.55),(33.8,-8.45),(34.9,-7.5),(35.6,-6.1),(35.3,-4.8),(34.5,-3.6),(33.4,-2.9),(32.6,-1.9),(28.6,-3)]
    CAUDAL = [(38.2,-1.9),(39.2,-2.4),(40.7,-3.7),(42.7,-4.9),(44.6,-5.6),(46.3,-6.35),(47.4,-6.5),(48.2,-5.8),(48.4,-4.3),(48.2,-1.9),(47.9,.4),(47.8,1.8),(48.1,3.4),(48.1,5.2),(47.7,6.9),(46.9,7.15),(45.4,6.95),(43.3,5.8),(41.2,4.5),(39.4,3.2),(38.2,2.5)]
if DOR:                                              # swept dorsal and anal with pointed tips, forked tail with the black rays standing out in the notch
    SOFT = [(19.8,4.6),(19.9,6.5),(21.4,8.5),(22.7,9.6),(23.8,10.4),(25.2,10.9),(25.25,9.3),(25.8,7.7),(26.4,6.4),(27.3,5.4),(27.0,4.4),(26.4,3.6)]
    ADIPOSE = [(33.0,2.7),(33.4,3.9),(34.3,4.7),(35.3,5.1),(36.0,4.7),(36.3,4.1),(35.9,3.6),(35.2,3.2),(34.8,2.2)]
    ANAL = [(26.8,-4.0),(26.9,-5.3),(28.6,-7.2),(30.0,-8.3),(31.8,-9.3),(31.6,-7.6),(32.1,-6.7),(33.4,-5.7),(34.9,-4.2),(36.5,-3.1),(35.6,-2.2),(34.6,-1.2)]
    CAUDAL = [(38.2,-1.4),(39.6,-2.0),(41.5,-4.0),(43.3,-5.5),(45.0,-6.3),(47.5,-7.5),(47.2,-5.2),(46.9,-4.0),(46.2,-2.3),(45.7,-1.0),(46.2,-.5),(46.6,.35),(46.2,1.2),(45.8,1.7),(46.1,3.3),(46.7,5.0),(48.0,7.7),(45.9,7.5),(43.3,6.1),(41.3,4.5),(39.7,3.1),(38.2,2.3)]
if MAH:                                              # everything swept to a point, the tail deeply forked
    SOFT = [(16.7,3.4),(16.9,4.9),(18.6,6.5),(20.3,8.1),(21.6,9.4),(22.4,9.9),(22.7,8.6),(23.0,7.0),(23.3,5.7),(23.8,4.9),(24.3,4.4),(24.0,3.4),(23.4,2.8)]
    ANAL = [(28.0,-2.2),(28.2,-3.2),(29.4,-4.5),(31.2,-5.9),(32.7,-7.1),(32.8,-4.7),(33.2,-3.7),(33.7,-2.8),(32.9,-2.0),(31.6,-1.0)]
    CAUDAL = [(38.2,-1.5),(39.4,-2.5),(40.8,-3.4),(43.8,-4.7),(45.8,-5.6),(48.1,-5.75),(47.6,-4.3),(46.4,-2.85),(45.6,-1.8),(44.8,-.95),(43.9,-.3),(43.5,.3),(43.9,1.3),(45.0,2.3),(45.6,2.9),(46.6,4.5),(47.3,5.8),(47.9,7.4),(45.9,7.1),(43.6,6.0),(42.1,5.1),(40.2,4.1),(38.8,2.9),(38.2,2.0)]
if ARO:                                              # dorsal and anal far back, sweeping past the tail root; a full tail, blunt behind
    SOFT = [(29.6,4.6),(30.2,5.5),(31.4,6.4),(32.7,7.2),(33.9,7.75),(35.2,7.75),(36.4,7.4),(37.8,7.05),(39.0,6.25),(39.8,5.0),(39.6,4.0),(38.9,2.95),(38.0,2.35),(37.2,1.4),(34.6,3),(32,4)]
    ANAL = [(27.0,-6.4),(27.8,-7.6),(29.2,-8.85),(30.6,-9.85),(32.5,-10.45),(34.2,-10.45),(35.5,-10.05),(37.0,-8.9),(38.3,-7.45),(39.2,-6.65),(39.65,-5.4),(39.6,-4.4),(39.1,-3.5),(38.2,-2.85),(37.2,-1.4),(35,-3),(31,-6)]
    CAUDAL = [(38.2,1.55),(39.6,2.05),(41.0,3.4),(42.4,4.55),(43.7,5.5),(44.6,5.45),(45.6,4.55),(46.3,3.6),(46.9,2.0),(47.5,-.5),(47.1,-2.1),(46.2,-4.0),(45.0,-5.4),(44.0,-6.0),(42.7,-5.75),(41.6,-5.0),(40.5,-3.8),(39.6,-2.7),(38.2,-2.0)]
if BARRA:                                            # spiny fin with a short first spine and a tall third, ragged behind; round soft fin; broad fan of a tail
    DORSAL = [(14.4,6),(14.6,8.3),(15.2,9.5),(15.9,9.3),(16.2,9.0),(17.2,11.0),(18.7,12.7),(20.0,13.3),(20.6,12.5),(21.6,11.6),(22.7,10.2),(23.8,8.9),(24.8,7.9),(24.8,5)]
    SOFT = [(24.9,5),(25.2,7.9),(26.8,9.3),(28.7,10.4),(30.8,10.9),(32.7,10.6),(34.3,9.5),(35.4,7.9),(35.7,6.2),(35.3,4.6),(34.5,3.4),(33.4,2.6),(27,4)]
    ANAL = [(27.4,-4.4),(27.7,-6.6),(28.8,-7.9),(30.4,-9.0),(32.2,-9.4),(33.9,-8.8),(35.1,-7.4),(35.6,-5.7),(35.3,-4.1),(34.6,-2.9),(33.6,-1.6),(28.4,-3)]
    CAUDAL = [(38.2,-2.2),(39.4,-3.0),(41.2,-4.6),(43.2,-6.2),(45.0,-7.0),(46.4,-6.5),(47.5,-4.8),(48.1,-2.5),(48.3,0),(48.2,2.6),(47.6,5.0),(46.5,6.8),(45.0,7.3),(43.2,6.6),(41.2,5.0),(39.4,3.4),(38.2,2.5)]
if CARP:                                             # one long sail, tall in front and hollow behind the peak; forked tail with full lobes
    SOFT = [(15.6,6.6),(15.9,8.0),(17.0,10.0),(18.4,11.35),(19.2,11.85),(19.85,11.8),(20.4,10.75),(21.7,10.1),(24,9.65),(27,9.0),(30,7.95),(32,6.7),(33.5,5.7),(34.2,4.85),(34.0,4.1),(33.2,3.0),(26,5)]
    ANAL = [(28.0,-5.4),(28.4,-6.5),(29.7,-7.95),(31.3,-9.25),(32.5,-9.75),(33.3,-9.7),(33.5,-8.5),(33.6,-5.9),(33.8,-4.7),(34.2,-4.0),(33.9,-3.3),(33.0,-2.2),(30,-4)]
    CAUDAL = [(38.2,3.0),(39.9,3.95),(41.5,4.85),(43.0,5.75),(44.8,6.6),(46.3,7.05),(47.7,7.15),(47.75,5.9),(47.3,4.8),(46.0,2.95),(44.8,1.7),(44.3,.5),(44.6,-.1),(45.5,-1.0),(46.1,-1.8),(46.9,-3.6),(47.7,-5.0),(47.8,-5.85),(46,-5.85),(44.5,-5.55),(42.5,-4.8),(40.5,-3.7),(38.2,-2.5)]
def adipose(P):
    if DOR: t, y = ty(P); return rgba(mix(solid(t.shape, (178, 142, 56)), FIN, step(33.6, 35.6, t)), inside(t, y, ADIPOSE))
    if BROWN:                                            # olive, edged in red
        t, y = ty(P); rim = inside(t, y, ADIPOSE) & ~(inside(t + .62, y + .30, ADIPOSE) & inside(t, y + .42, ADIPOSE)); col = np.where(rim[..., None], (214, 78, 40), (150, 118, 62))
        return rgba(mix(col, DARK, 1 - step(.22, .34, np.hypot(t - 34.6, y - 3.6))), inside(t, y, ADIPOSE))
    t, y = ty(P); col = mix(solid(t.shape, (150, 142, 90)), (128, 130, 108), step(33.4, 35.2, t))
    rim = inside(t, y, ADIPOSE) & ~(inside(t + .30, y + .12, ADIPOSE) & inside(t, y + .26, ADIPOSE))
    col = mix(col, DARK, np.maximum(rim * step(34.4, 35.2, t) * .75, np.where(np.minimum(np.hypot(t - 35.0, y - 3.75), np.hypot(t - 36.1, y - 3.8)) < .27, .9, 0)))
    return rgba(col, inside(t, y, ADIPOSE))
def dorsal(P):
    t, y = ty(P); h = y - top(t); k = (t - 16.7 - h*.22) / .92
    col = mix(solid(t.shape, FIN), FIN_PALE, step(.3, 3.2, h) * .55)
    col = mix(col, (84, 94, 80), step(.5, .7, noise(t*1.6, h*1.3)) * .40)
    col = rays(col, k, .80)
    if GILL: col = mix(col, (48, 60, 58), step(.45, .75, noise(t*.9 + 3, h*.9)) * .35)
    if PEA: col = mix(col, (214, 224, 206), specks(t*1.1, h*1.1, 1.05, .40, 12) * .60)
    if BARRA:                                            # stout spines with thin skin between
        k = (t - 14.6 - h*.30) / 1.42; col = mix(solid(t.shape, (104, 102, 86)), (168, 164, 138), step(.4, 3.6, h) * .7); col = mix(col, (222, 214, 178), 1 - step(.10, .24, np.abs(k - np.round(k)))); col = mix(col, (56, 54, 44), np.exp(-((np.abs(k - np.round(k)) - .27) / .07)**2) * .6)
    f = (k + .5) % 1
    return rgba(col, inside(t, y + .32*np.sin(f*math.pi), DORSAL))
def soft_dorsal(P):
    t, y = ty(P); h = y - top(t); k = (t - h*(.80 if DOR or MAH else .60)) / .80
    col = mix(solid(t.shape, FIN), FIN_PALE, step(.6, 4.6, h) * .60)
    col = mix(col, (84, 94, 80), step(.52, .7, noise(t*1.5 + 4, h*1.5)) * .35)
    col = rays(col, k, .35 if TROUT else .85)
    if NEW: col = rays(mix(solid(t.shape, FIN), FIN_PALE, step(.6, 4.6, h) * .60), k, .6)
    if ARO: col = rays(mix(mix(solid(t.shape, (74, 40, 32)), (190, 108, 52), step(.5, 1.5, h)), (216, 128, 58), step(1.5, 3.6, h) * .8), (t - h*.95) / .82, .70, .42)
    if BARRA: col = mix(rays(mix(solid(t.shape, (92, 90, 74)), (156, 150, 116), step(.5, 4.0, h)), (t - h*.75) / .86, .75, .42), (62, 62, 52), step(3.4, 4.6, h) * .35)
    if CARP: col = mix(rays(mix(solid(t.shape, (94, 70, 44)), (138, 106, 66), step(.6, 4.2, h)), (t - h*.55) / .95, .75, .42), (84, 70, 40), (1 - step(.25, .60, np.abs(t - 16.5 - np.maximum(h, 0)*.50))) * .85)    # saw-edged first spine
    if PEA: col = mix(col, (222, 230, 212), specks(t*1.05, h*1.05, 1.05, .72, 12) * .78)
    if DOR: col = mix(mix(col, (150, 124, 52), (1 - step(.2, 2.2, h)) * .75), (118, 88, 36), specks((t - h*.6)*1.1, h*.9, 1.0, .42, 4) * step(.8, 2, h) * .55)
    if MAH: col = mix(mix(col, (176, 168, 140), (1 - step(1.4, 5.0, h)) * .85), (128, 118, 92), (1 - step(.32, .62, np.abs(t - 18.3 - np.maximum(h, 0)*.80))) * .85)       # stout first spine
    if BROWN: return rgba(mix(mix(mix(col, (232, 208, 146), specks((t - h*.6)*1.0, y*.9, 1.1, .70, 21, .12) * .5), DARK, specks((t - h*.6)*1.0, y*.9, 1.1, .70, 21) * .88), (236, 220, 178), step(3.8, 4.9, h) * .55), inside(t, y, SOFT))
    if RAIN: return rgba(mix(mix(col, DARK, specks((t - h*.6)*1.35, h*1.05, .82, .80, 21) * .88), (236, 236, 226), step(3.5, 4.3, h) * .70), inside(t, y, SOFT))
    if TROUT: col = mix(mix(col, DARK, specks((t - h*.6)*1.25, y*1.1, .78, .92, 21) * .92), (124, 128, 104), step(3.7, 4.9, h) * .8)
    if GILL: col = mix(col, (22, 28, 30), (1 - step(.7, 1.6, np.hypot((t - 30.2 - (h - 2.4)*.45) / 1.35, (h - 2.4) / 1.5))) * .85)          # dark thumbprint at the back of the fin
    return rgba(col, inside(t, y, SOFT))
def anal(P):
    t, y = ty(P); h = bot(t) - y; k = (t - h*.60) / .80
    col = mix(solid(t.shape, (160, 166, 150)), (202, 204, 188), step(.4, 4, h) * .7)
    if TROUT: col = mix(solid(t.shape, (224, 150, 130)), (200, 118, 106), step(.4, 3.6, h))
    if RAIN: col = mix(mix(solid(t.shape, (206, 178, 160)), (196, 124, 110), step(.3, 1.8, h)), (246, 244, 238), (1 - step(.25, .65, t - np.interp(-y, [2.9, 4.2, 5.6, 6.75, 7.1], [29.6, 29.7, 31.0, 32.6, 33.8]))) * step(.8, 1.6, h))     # white leading edge
    if SMALL or GILL or NEW: col = mix(solid(t.shape, FIN), FIN_PALE, step(.4, 4, h) * .7)
    if PEA: col = mix(solid(t.shape, (226, 104, 44)), (236, 72, 34), step(.6, 3.6, h))
    if DOR: col = mix(col, (255, 132, 30), step(1.2, 3.4, h) * .7)
    if MAH: col = mix(col, (255, 176, 44), step(1.0, 3.2, h) * .75)
    if ARO: col = mix(mix(solid(t.shape, (240, 138, 46)), (246, 92, 32), step(.2, 1.4, h)), (222, 60, 26), step(2.2, 4.6, h) * .8)
    if BARRA: col = mix(mix(solid(t.shape, (120, 116, 92)), (168, 160, 118), step(.4, 3.0, h)), (70, 68, 56), step(2.8, 4.4, h) * .5)
    if CARP: col = mix(mix(solid(t.shape, (178, 128, 62)), (216, 134, 50), step(.4, 2.4, h)), (206, 104, 36), step(2.6, 5.6, h) * .8)
    if BROWN: col = mix(mix(solid(t.shape, (206, 168, 84)), (228, 188, 92), step(.4, 3.4, h)), (250, 244, 226), (1 - step(.20, .55, t - np.interp(-y, [2.6, 3.7, 5.1, 6.0], [30.7, 30.7, 32.2, 34.1]))) * step(.5, 1.2, h))     # white leading edge
    return rgba(rays(col, k, .34 if TROUT else .62), inside(t, y, ANAL))
def caudal(P):
    t, y = ty(P); c = .45; s = (t - 38.4) / 9.5
    k = (y - c) / (2.2 + np.maximum(t - 38.4, 0)*.44) * 7
    col = mix(solid(t.shape, (128, 137, 122)), (188, 192, 178), step(.05, .7, s)) if not SMALL and not GILL and not NEW else mix(solid(t.shape, np.array(FIN)*.86), FIN_PALE, step(.05, .7, s)*.85)
    if TROUT: col = mix(mix(mix(solid(t.shape, (214, 208, 196)), (198, 186, 126), step(-1.4, .4, y)), (92, 87, 62), step(.08, .34, s)), (160, 146, 118), step(.44, .88, s))      # dark root, paler toward the edge
    if RAIN: col = mix(mix(solid(t.shape, (150, 156, 116)), (112, 116, 84), step(.06, .32, s)), (158, 156, 128), step(.45, .95, s))
    if BROWN: col = mix(mix(solid(t.shape, (178, 140, 72)), (150, 112, 60), step(.1, .5, s)), (206, 164, 90), step(.6, .95, s))
    col = rays(col, k, .45*step(.12, .40, s) if TROUT else .78, .45)
    if ARO:                                               # smoky over the top third, red-orange below, deeper toward the edge
        high = step(.4, 1.5, y - .20*(t - 39) + (noise(t*1.4, y*1.4) - .5)*.7); red = mix(mix(solid(t.shape, (236, 156, 62)), (246, 112, 40), step(.05, .35, s)), (226, 62, 28), step(.45, .95, s) * .85)
        return rgba(rays(mix(red, mix(solid(t.shape, (96, 58, 42)), (120, 66, 44), step(.2, .9, s)), high * .92), k*1.25, .60, .45), inside(t, y, CAUDAL))
    if BARRA: return rgba(mix(rays(mix(mix(solid(t.shape, (116, 112, 88)), (178, 164, 98), step(.02, .45, s)), (120, 112, 76), step(.60, .95, s)), k*1.25, .70, .45), (58, 58, 48), step(.88, 1.0, s) * .6), inside(t, y, CAUDAL))
    if CARP:                                              # olive above, warming to orange in the lower lobe
        low_ = 1 - step(-2.4, 1.6, y + (noise(t*1.2, y*1.2) - .5)*1.6); col = mix(mix(solid(t.shape, (106, 80, 48)), (146, 112, 68), step(.05, .8, s)), mix(solid(t.shape, (182, 128, 60)), (212, 116, 40), step(.10, .85, s)), low_)
        return rgba(rays(col, k*1.25, .70, .45), inside(t, y, CAUDAL))
    if PEA:                                              # grey-blue and spotted above, red below
        high = step(-.9, .3, y + (noise(t*1.4, y*1.4) - .5)*.8); col = rays(mix(mix(solid(t.shape, (232, 92, 40)), (222, 52, 30), step(.3, .9, s)), mix(solid(t.shape, (108, 126, 112)), (134, 156, 146), step(.2, .8, s)), high), k, .55, .5)
        col = eyespot(mix(col, (226, 234, 218), specks(t*1.0, y*1.0, 1.05, .74, 12) * high * .80), t, y); return rgba(col, inside(t, y, CAUDAL))
    if DOR:                                               # gold at the root, orange lobes flushed red at the edge, the black stripe widening through the middle
        col = mix(mix(col, (255, 190, 62), (1 - step(.05, .35, s)) * .7), (250, 84, 26), step(.42, .95, s + .25*(noise(t*.9, y*.9) - .5)) * .70); w = .72 + .055*np.maximum(t - 38, 0)
        return rgba(mix(rays(col, k, .35, .6), (28, 26, 22), (1 - step(w, w + .5, np.abs(y - .35 + .3*(noise(t*1.6, y*1.6) - .5)))) * .96), inside(t, y, CAUDAL))
    if MAH: return rgba(mix(mix(col, (214, 196, 150), (1 - step(.02, .38, s)) * .80), (250, 164, 30), step(.40, .95, s) * .75), inside(t, y, CAUDAL))
    if BROWN: return rgba(mix(col, DARK, specks(t*.80, y*.9, 1.15, .42*step(.6, 2.2, y), 33) * .75), inside(t, y, CAUDAL))
    if RAIN: return rgba(mix(col, DARK, specks(t*1.05, (y - c)*1.35/(1 + .05*np.maximum(t - 40, 0)), .78, np.interp(s, [.0, .6, 1], [.72, .74, .50]), 33) * .86), inside(t, y, CAUDAL))
    if TROUT: col = mix(col, DARK, specks(t*.80, (y - c)*1.5/(1 + .05*np.maximum(t - 40, 0)), .70, np.interp(s, [.1, .7, 1], [.78, .66, .30]), 33) * .85)
    elif not GILL: col = mix(col, DARK, (1 - step(38.8, 40.6, t + np.abs(y - c)*.2)) * .55)
    if SMALL: col = mix(col, DARK, step(45.6, 47.4, t + np.abs(y - c)*.10) * .45)
    return rgba(col, inside(t, y, CAUDAL))
def fan(root, e_len, e_wid, length, width, base, tip):
    def f(P):
        a = (P - root) @ e_len / length; b = (P - root) @ e_wid / width
        half = .20 + .34*np.sin(np.clip(a, 0, 1)*np.pi*.60); lim = 1 - .75*np.clip(np.abs(b) - .16, 0, 1)**1.4
        col = mix(solid(a.shape, base), tip, step(.12, .38, a))
        ray = rays(col, b / (.25 + .75*np.clip(a, 0, 1)) * 6 + .5, .80, .40)
        return rgba(np.where((a > .2)[..., None], ray, col), (np.abs(b) < half) & (a < lim) & (a > -.03))
    return f

def blade(root, e_len, e_wid, length, width, base, tip, outline):
    """Straight-edged paired fin; outline in shares of length and width."""
    def f(P):
        a = (P - root) @ e_len / length; b = (P - root) @ e_wid / width
        col = mix(solid(a.shape, base), tip, step(.25, .95, a)); k = np.arctan2(b*width, a*length + .9) * 9 + .5
        col = mix(col, np.array(base) * .55, step(.35, 1.05, np.abs((k % 1) - .5) * 2) * step(.12, .3, a) * .55)
        return rgba(col, inside(a, b, outline))
    return f

# ---------------------------------------------------------------- bones
M.bone('root', None, at(20))
M.bone('body', 'root', at(15.5*HL)); M.bone('head', 'body', at(14.2*HL)); M.bone('jaw', 'head', at(*HINGE))
for s, x in (('_r', 1), ('_l', -1)):
    M.bone('maxilla' + s, 'head', at(LIP_A[0], LIP_A[1], 1.5*HW*x)); M.bone('gill' + s, 'head', at(9.1*HL, -1.5*HD, 4.1*HW*x))
SEG = ['body', 'spine1', 'spine2', 'spine3', 'spine4', 'spine5']
for name, parent, t in zip(SEG[1:], SEG, JOINTS[1:]): M.bone(name, parent, at(t, .4))
M.bone('tail', 'spine5', at(39.0, .4)); M.bone('tail_tip', 'tail', at(43.6, .4))

full = lambda t: np.linspace(0, math.pi, 9)
for name, a, b in zip(SEG, JOINTS, JOINTS[1:]):
    M.tube(name, ring, np.linspace(a, b, max(2, round((b - a) / (1.4 if PHOTO else 1.75))) + 1), full, skin('body'), ((.35 if PHOTO else 1.0) if name == 'body' else .6, .8))
for lo, hi in ((0, math.pi/2), (math.pi/2, math.pi)):
    M.patch('spine5', [ring(39.0, lo), ring(40.6, lo) - [0, .9*(lo == 0), 0], ring(39.0, hi), ring(40.6, hi) + [0, .9*(lo > 0), 0]], skin('body'), 'spine5')

upper = lambda t: np.linspace(0, phi_at(t, float(mouth(t))), 7)
lower = lambda t: np.linspace(phi_at(t, float(mouth(t))), math.pi, 5 if ARO else 4)
def cut(paint, t0, shrink=1.):
    def f(P):
        px = paint(P); y = P[...,1] - Y0 - float(AXIS(t0))
        px[..., 3] = np.minimum(px[..., 3], np.where((np.abs(P[...,0]) < half_width(t0, y)*shrink) & (y < top(t0)) & (y > bot(t0)), 255, 0)); return px
    return f
ME = MOUTH_END / 6.4; mid = 11.4*HL
M.tube('head', ring, [q*ME for q in (.12, .7, 1.6, 2.8, 4.2, 5.4, 6.4)], upper, skin('head'), (0, .4))
M.tube('head', ring, [MOUTH_END + q*(mid - MOUTH_END) for q in ((0, .17, .34, .51, .68, .84, 1) if PHOTO else (0, .32, .68, 1))], full, skin('head'), (.1, .1))
M.tube('head', ring, [mid, 12.1*HL, 12.9*HL, 13.6*HL, 14.3*HL] if PHOTO else [mid, 12.9*HL, 14.3*HL], full, skin('under'), (.1, 1.2))
M.plate('head', at(.13, NOSE[0]), [0,1,0], [0,0,-1], 2.6, NOSE[1], cut(skin('head'), .13))
jutting = lambda t, phi: ring(t, phi) - [0, 0, JUT*max(0, 1 - t/(4*ME))]
M.tube('jaw', jutting if JUT else ring, [q*ME for q in ((.0, .35, .7, 1.2, 1.8, 2.4, 3.1, 3.8, 4.5, 5.2, 5.9, 6.9) if ARO else (.0, .7, 1.7, 3.0, 4.4, 5.6, 6.9))], lower, skin('jaw'), (0, .9), lined=True)
M.plate('jaw', at(.01 - JUT, CHIN), [0,1,0], [0,0,-1], 2.0, .8, cut(skin('jaw'), .01))
M.atlas.begin()
for a, b in ((.15*ME, 2.3*ME), (2.3*ME, 4.4*ME), (4.4*ME, 6.6*ME)):
    for nm, dy, sgn, paint in (('head', .03, -1, palate), ('jaw', -.38, 1, jaw_floor)):
        b = min(b, 5.9*ME) if nm == 'jaw' else b
        ca, cb = at(a, float(mouth(a)) + dy), at(b, float(mouth(b)) + dy)
        d = unit(cb - ca); n = np.cross(d, [1., 0, 0]); n = n * sgn * np.sign(n[1])
        M.plate(nm, (ca + cb)/2, d, n, 2 * float(max(wid(a), wid(b))), np.linalg.norm(cb - ca) + .1, paint, px=4)
M.atlas.begin()
# lip leaf, bent once so it follows the head
def lip_point(s, v):
    t, y = LIP_A + LIP_D*s*LIP_L + LIP_N*v
    p = ring(max(t, .15), phi_at(max(t, .15), max(y, float(bot(max(t, .15))) * .98))); p[1], p[2] = y + Y0 + float(AXIS(t)), t + Z0
    p[0] = max(p[0], float(wid(max(t, .15))) * .80); return p
cuts = [0, .22, .5, 1.0]
for a, b in zip(cuts, cuts[1:]):
    M.patch('maxilla_r', [lip_point(a, 1.15*LIP_W), lip_point(b, 1.15*LIP_W), lip_point(a, -.82*LIP_W), lip_point(b, -.82*LIP_W)], maxilla, 'maxilla_l', (.02, .02), .20, 5.6)
c = at(3.7*ME, -1.2*ME, 2.0*HW); n = unit(np.array([1., .10, -.24]))
M.plate('maxilla_r', c, [0,1,0], n, 7.2, 9.2, cheek_skin, 'maxilla_l', True, 5)
M.tube('gill_r', ring, [GILL0] + [q*HL for q in (10.2, 11.8, 13.4, 15.0 + .4*BROWN + 1.1*PEA + .6*MAH + .4*PHOTO)], lambda t: np.linspace(.27*math.pi, .90*math.pi, 7), skin('gill'), lift=.14, mirror='gill_l')

pt = phi_at(EYE[0], EYE[1]); c = ring(EYE[0], pt)
n = unit(np.cross(ring(EYE[0], pt - .05) - ring(EYE[0], pt + .05), ring(EYE[0] + .1, pt) - ring(EYE[0] - .1, pt))); n = n * np.sign(n[0])
n = unit(n + [.45, -.10, 0]); up = unit(np.array([0, 1., 0]) - n*n[1]); fw = np.cross(up, n); fw = fw * np.sign(fw[2]); r = EYE[2]
disc = lambda rgb, rad: (lambda P: rgba(solid(P.shape[:2], rgb), np.hypot((P - c) @ fw, (P - c) @ up) < rad))
big = max(1, r)
M.plate('head', c + n*.10, up, n, 2.5*big, 2.5*big, disc((52, 60, 50), r*1.16), 'head', px=6)
M.plate('head', c + n*.26, up, n, 2.2*big, 2.2*big, eye(c, fw, up, r), 'head', px=9)
M.plate('head', c + n*.42, up, n, 1.2*big, 1.2*big, lambda P: np.where((np.hypot((P-c)@fw + .26*r, (P-c)@up - .28*r) < .17*r)[..., None], (240,245,240,255.), disc((12,13,13), .50*r)(P)), 'head', px=9)
M.atlas.begin()

if DOR:                                              # teeth: a row along the edge of the lip bone, which swings upright with it, another standing up inside the jaw
    def fangs(up):
        def f(P):
            t, y = ty(P); h = (y - mouth(t)) * (1 if up else -1); k = np.abs(((t*1.55) % 1) - .5) * 2
            return rgba(mix(solid(t.shape, (250, 246, 232)), (206, 186, 140), step(.25, -.05, h)), (h > -.25) & (h < .55*(1 - k) + .04))
        return f
    for a, b in ((.6, 1.9), (1.9, 3.3), (3.3, 4.7)):
        y = lambda t, d: ring(t, phi_at(t, float(mouth(t)) + d)); M.atlas.begin()
        M.patch('maxilla_r', [y(a, .25), y(b, .25), y(a, -.62), y(b, -.62)], fangs(False), 'maxilla_l', lift=.30, px=8, lined=True)
        M.patch('jaw', [y(a, .62), y(b, .62), y(a, -.25), y(b, -.25)], fangs(True), 'jaw', lift=-.35, px=8, lined=True)
if MAH:                                              # two pairs of barbels: tip of the snout, corner of the mouth
    for i, (t, y, l) in enumerate(((1.4, -.75, 2.0), (3.5, -1.6, 3.2))):
        nm = f'barbel{i + 1}'; root = ring(t, phi_at(t, y)); d = unit(np.array([.34, -.74, .58])); up = -d; n = unit(np.cross(up, [0, .3, 1])); M.bone(nm + '_r', 'head', root); M.bone(nm + '_l', 'head', root * MIRROR)
        M.plate(nm + '_r', root + d*l*.46, up, n, .62, l, lambda P, root=root, d=d, l=l, n=n: (lambda s, w: rgba(mix(solid(s.shape, (246, 230, 184)), (222, 188, 120), s), (np.abs(w + .12*np.sin(s*5)) < .22 - .12*s) & (s > -.06) & (s < 1)))((P - root) @ d / l, (P - root) @ np.cross(d, n)), nm + '_l', True, 8)

def barbel(name, parent, root, d, l, wide, root_col, tip_col):
    d = unit(np.array(d, float)); up = -d; n = unit(np.cross(up, [0, .3, 1])) if abs(d[1]) > .5 else unit(np.cross(up, [0, 1., 0])); side = np.cross(up, n); M.bone(name + '_r', parent, root); M.bone(name + '_l', parent, root * MIRROR)
    def paint(P): s, w = (P - root) @ d / l, (P - root) @ side; return rgba(mix(solid(s.shape, root_col), tip_col, s), (np.abs(w + .12*np.sin(s*4.5)) < wide*(.40 - .22*s)) & (s > -.06) & (s < 1))
    M.plate(name + '_r', root + d*l*.46, up, n, wide*1.5, l, paint, name + '_l', True, 8)
if ARO: barbel('barbel1', 'jaw', at(.05 - JUT, -.05, .36), (.22, .05, -.97), 2.5, .60, (250, 214, 120), (196, 120, 50))         # carried ahead of the chin
if CARP:
    barbel('barbel1', 'head', ring(1.5, phi_at(1.5, float(mouth(1.5)) + .55)), (.50, -.72, .48), 1.3, .55, (236, 172, 110), (196, 126, 70))
    barbel('barbel2', 'head', ring(2.75, phi_at(2.75, float(mouth(2.75)) + .15)), (.42, -.76, .50), 2.7, .66, (236, 172, 110), (190, 118, 64))

FINS = {}
TAIL0 = 40.9                                         # the skin runs out over the tail fin in a rounded edge, so that the two grow together
def grown(paint, edge):
    """A fin that takes on the skin where it leaves the body: edge(t, y) is above 0 on the fin, below on the body."""
    def f(P):
        img = paint(P); t, y = ty(P); q = P.copy(); q[..., 2] = np.minimum(t, 43.2) + Z0; q[..., 1] = .4 + Y0 + (y - .4)*.86 if edge is tail_edge else P[..., 1]; d = edge(t, y) + (noise(t*2.6, y*2.6) - .5) * .5; img[..., :3] = mix(img[..., :3], skin('body')(q)[..., :3], 1 - (step(-1.1, .9, d) if edge is tail_edge else step(-.35, .55, d))); return img
    return f
def tail_edge(t, y): m = (float(top(39.0)) + float(bot(39.0))) / 2; r = (float(top(39.0)) - float(bot(39.0))) / 2; return t - (TAIL0 + 2.1*np.clip(1 - ((y - m) / r)**2, 0, 1) - 3.5*step(r - .55, r + .1, np.abs(y - m)))
back_edge = lambda t, y: np.minimum(y - top(np.minimum(t, 40.6)) - .10, 9.); belly_edge = lambda t, y: bot(np.minimum(t, 40.6)) - .10 - y
LAP = .14                                            # neighbouring pieces share a sliver, painted alike: no hairline between them
def fin(prefix, paint, a, b, ylo, yhi, anchor):
    cuts = [a] + [t for t in (JOINTS[:-1] if ARO else JOINTS) if a < t < b and prefix != 'adipose'] + [b]; FINS[prefix] = []
    for i, (p, q) in enumerate(zip(cuts, cuts[1:]), 1):
        owner = ([s for s, j0, j1 in zip(SEG, JOINTS, JOINTS[1:]) if j0 <= (p+q)/2 < j1] or [SEG[-1]])[0]
        lo, hi = ylo(p, q), yhi(p, q); nm = f'{prefix}{i}'
        M.bone(nm, owner, at((p+q)/2, lo if anchor == 'low' else hi)); M.upright(nm, p - LAP*(i > 1), q + LAP*(i < len(cuts) - 1), lo, hi, grown(paint, back_edge if anchor == 'low' else belly_edge), Z0, Y0); FINS[prefix].append(nm)
low = lambda p, q: float(min(top(p), top(q))) - .8
if RAIN:
    FINS['dorsal'] = []; fin('soft_dorsal', soft_dorsal, 19.6, 28.2, low, lambda p, q: 10.3, 'low'); fin('adipose', adipose, 32.9, 36.7, low, lambda p, q: 4.8, 'low')
    fin('anal', anal, 29.5, 35.8, lambda p, q: -7.3, lambda p, q: float(max(bot(p), bot(q))) + .8, 'high')
elif TROUT:
    FINS['dorsal'] = []
    fin('soft_dorsal', soft_dorsal, 20.3, 29.1, low, lambda p, q: 10.9, 'low')
    fin('adipose', adipose, 32.7, 37.4, low, lambda p, q: 4.7, 'low')
    fin('anal', anal, 30.6, 36.9, lambda p, q: -6.6, lambda p, q: float(max(bot(p), bot(q))) + .8, 'high')
elif PEA:
    fin('dorsal', dorsal, 13.2, 25.2, low, lambda p, q: 10.7, 'low'); fin('soft_dorsal', soft_dorsal, 25.2, 35.9, low, lambda p, q: 10.3, 'low')
    fin('anal', anal, 28.0, 35.7, lambda p, q: -8.8, lambda p, q: float(max(bot(p), bot(q))) + .8, 'high')
elif DOR:
    FINS['dorsal'] = []; fin('soft_dorsal', soft_dorsal, 19.8, 27.4, low, lambda p, q: 11.1, 'low'); fin('adipose', adipose, 33.0, 36.4, low, lambda p, q: 5.3, 'low')
    fin('anal', anal, 26.8, 36.6, lambda p, q: -9.5, lambda p, q: float(max(bot(p), bot(q))) + .8, 'high')
elif MAH:
    FINS['dorsal'] = []; fin('soft_dorsal', soft_dorsal, 16.7, 24.4, low, lambda p, q: 10.1, 'low')
    fin('anal', anal, 28.0, 33.8, lambda p, q: -7.3, lambda p, q: float(max(bot(p), bot(q))) + .8, 'high')
elif ARO:
    FINS['dorsal'] = []; fin('soft_dorsal', soft_dorsal, 29.6, 39.9, low, lambda p, q: 8.0, 'low')
    fin('anal', anal, 27.0, 39.75, lambda p, q: -10.7, lambda p, q: float(max(bot(p), bot(q))) + .8, 'high')
elif BARRA:
    fin('dorsal', dorsal, 14.4, 24.8, low, lambda p, q: 13.5 if q > 17 else 11.2, 'low'); fin('soft_dorsal', soft_dorsal, 24.9, 35.8, low, lambda p, q: 11.1, 'low')
    fin('anal', anal, 27.4, 35.7, lambda p, q: -9.6, lambda p, q: float(max(bot(p), bot(q))) + .8, 'high')
elif CARP:
    FINS['dorsal'] = []; fin('soft_dorsal', soft_dorsal, 15.6, 34.3, low, lambda p, q: 12.1 if p < 22 else 10.3 if p < 27 else 9.2, 'low')
    fin('anal', anal, 28.0, 34.3, lambda p, q: -10.0, lambda p, q: float(max(bot(p), bot(q))) + .8, 'high')
elif GILL:
    fin('dorsal', dorsal, 13.6, 24.2, low, lambda p, q: 14.7, 'low')
    fin('soft_dorsal', soft_dorsal, 24.2, 34.5, low, lambda p, q: 13.4 if p < 31 else 11.6, 'low')
    fin('anal', anal, 23.2, 33.7, lambda p, q: -12.3, lambda p, q: float(max(bot(p), bot(q))) + .8, 'high')
else:
    fin('dorsal', dorsal, 16.5, 24.75, low, lambda p, q: 11.4, 'low')
    fin('soft_dorsal', soft_dorsal, 24.75, 35.4, low, lambda p, q: 10.5 if p < 32 else 9.9, 'low')
    fin('anal', anal, 28.2, 35.1, lambda p, q: -9.1, lambda p, q: float(max(bot(p), bot(q))) + .8, 'high')
M.upright('tail', 38.2, 43.6 + LAP, *((-6.7, 7.1) if CARP else (-6.4, 6.8) if BARRA else (-5.6, 5.7) if ARO else (-6.6, 7.2) if NEW else (-6.0, 6.5) if GILL else (-4.9, 5.8)), grown(caudal, tail_edge), Z0, Y0); M.upright('tail_tip', 43.6 - LAP, 48.2, *((-8.7, 9.0) if CARP else (-7.2, 7.5) if BARRA else (-6.2, 6.2) if ARO else (-8.8, 9.4) if DOR or MAH else (-8.0, 8.7) if GILL else (-7.1, 7.5) if PEA else (-6.2, 7.1)), caudal, Z0, Y0)

def paired(name, root, direction, wide, length, width, base, tip, outline=None):
    d = unit(np.array(direction, float)); w = np.array(wide, float); w = unit(w - d*(w @ d))
    M.bone(name + '_r', 'body', root); M.bone(name + '_l', 'body', root * MIRROR)
    cut = blade(root, d, w, length, width, base, tip, outline) if outline else fan(root, d, w, length, width, base, tip)
    def rooted(P): img = cut(P); a = (P - root) @ d / length; img[..., :3] = mix(img[..., :3], skin('body')(P)[..., :3], (1 - step(.02, .30, a)) * .85); return img             # comes out of the skin, not stuck on it
    M.plate(name + '_r', root + d*length*.48, w, np.cross(d, w), length*1.04, width, rooted, name + '_l', True)
def traced(name, x, splay, lean, base, tip, pts):
    """Paired fin cut to an outline seen from the side: first and last points sit on the body, x is how far out it is rooted,
    splay how far out the tip reaches from there. With lean None the fin is a wing: seen from the front, a line."""
    q = np.array(pts, float); r = (q[0] + q[-1]) / 2; far = q[np.argmax(np.hypot(*(q - r).T))] - r
    d = unit(np.array([splay, far[1], far[0]])); w = np.array([lean or 0, far[0], -far[1]]); w = unit(np.cross(np.cross([0, 0, 1.], [splay, far[1], 0]), d)) if lean is None else unit(w - d*(w @ d)); w = w * np.sign(w[2] or 1) if lean is None else w
    ab = np.linalg.solve(np.array([[d[2], w[2]], [d[1], w[1]]]), (q - r).T).T; mid = (ab[:, 1].max() + ab[:, 1].min()) / 2
    L, W = ab[:, 0].max(), np.ptp(ab[:, 1]); paired(name, at(*r, x) + w*mid, d, w, L, W + .1, base, tip, [(a / L, (b - mid) / (W + .1)) for a, b in ab])
def wing(name, x, splay, base, tip, pts, arc=((0, 0), (.36, .62), (.72, .92), (1, 1))):
    """Paired fin cut to an outline seen from the side, bent along `arc` when seen from the front: shares of the way down, and of the way out."""
    # the outline was drawn over a picture taken 66 away: what reaches toward the camera looks larger there than it is
    q = np.array(pts, float); drop = (q[:, 1].max() - q[:, 1]) / np.ptp(q[:, 1]); near_ = 1 - (x + splay*np.interp(drop, *zip(*arc))) / 66; q = np.array([23., -2]) + (q - [23., -2])*near_[:, None]; pts = [tuple(p) for p in q]
    r = (q[0] + q[-1]) / 2; hi, lo_ = q[:, 1].max(), q[:, 1].min(); M.bone(name + '_r', 'body', at(*r, x)); M.bone(name + '_l', 'body', at(*r, x) * MIRROR); far = float(np.hypot(*(q - r).T).max())
    def paint(P):
        t, y = ty(P); a = np.hypot(t - r[0], y - r[1]) / far; k = np.arctan2(y - r[1] - .9, t - r[0] + .5) * 9
        col = mix(solid(t.shape, base), tip, step(.25, .95, a)); return rgba(mix(col, np.array(base) * .52, step(.35, 1.05, np.abs((k % 1) - .5) * 2) * step(.12, .3, a) * .55), inside(t, y, pts))
    for (a, u), (b, v) in zip(arc, arc[1:]):
        y0, y1 = hi - (hi - lo_)*a, hi - (hi - lo_)*b; near = q[(q[:, 1] <= y0 + 1.2) & (q[:, 1] >= y1 - 1.2)]; cut = [x0 + (x1 - x0)*(yy - ya)/(yb - ya) for (x0, ya), (x1, yb) in zip(q, np.roll(q, -1, 0)) for yy in (y0, y1) if min(ya, yb) <= yy <= max(ya, yb) and ya != yb] + [p[0] for p in q if y1 <= p[1] <= y0]
        z0, z1 = min(cut) - .15, max(cut) + .15; A, B = np.array([x + splay*u, y0]), np.array([x + splay*v, y1]); d = A - B; L = np.hypot(*d); up = np.array([d[0] / L, d[1] / L, 0.])
        c = at((z0 + z1) / 2, (y0 + y1) / 2, (A[0] + B[0]) / 2); c[1] = Y0 + (y0 + y1) / 2; M.plate(name + '_r', c, up, np.array([up[1], -up[0], 0.]), z1 - z0, L + .12, paint, name + '_l', True)
if BROWN:                                            # the rainbow's fins in amber
    paired('pectoral', at(11.9, -3.3, 2.35), (.44, -.14, 1), (.35, 1, 0), 5.4, 2.5, (190, 138, 62), (226, 180, 92), [(0,.14),(.45,.40),(.96,.46),(1,.30),(.86,-.12),(.62,-.46),(.24,-.40),(0,-.16)])
    paired('pelvic', at(22.4, -4.2, 1.1), (.28, -.52, 1), (.5, .8, .6), 5.6, 4.1, (210, 162, 74), (240, 208, 128), [(0,.16),(.52,.48),(.80,.10),(1,-.30),(.94,-.44),(.60,-.42),(.24,-.30),(0,-.14)])
elif PEA:
    traced('pectoral', 4.15, 1.5, -.10, (176, 160, 84), (212, 200, 132), [(12.8,-1.2),(13.7,-.1),(14.9,.5),(17.0,.8),(20.0,1.1),(20.0,.5),(19.6,-.3),(18.3,-1.2),(17.6,-2.5),(16.3,-3.3),(14.7,-3.4),(13.1,-2.9)])
    traced('pelvic', 1.4, .28, .35, (232, 112, 46), (226, 62, 32), [(12.1,-5.0),(12.6,-6.7),(13.7,-8.0),(14.9,-9.3),(15.8,-9.9),(16.2,-9.7),(16.2,-8.3),(16.5,-6.9),(15.7,-6.0),(14.6,-5.2)])
elif DOR:
    traced('pectoral', 2.9, 5.8, None, (250, 160, 48), (255, 146, 44), [(10.6,-4.7),(12.2,-5.7),(13.9,-6.5),(15.4,-7.2),(17.5,-7.8),(16.6,-7.0),(15.8,-5.7),(15.0,-4.6),(13.4,-4.2),(11.4,-4.0)])
    traced('pelvic', 1.5, 1.3, None, (250, 156, 44), (252, 116, 30), [(19.6,-5.1),(20.9,-6.9),(22.2,-8.1),(23.3,-9.0),(25.1,-9.4),(24.4,-8.5),(23.8,-7.0),(23.5,-6.3),(22.7,-5.7),(22.0,-5.0)])
elif MAH:
    traced('pectoral', 2.7, 5.6, None, (250, 214, 116), (255, 232, 150), [(10.7,-2.3),(10.9,-3.3),(11.6,-4.7),(12.9,-6.0),(14.4,-7.1),(16.1,-7.7),(15.9,-6.0),(15.5,-4.2),(15.4,-2.5)])
    traced('pelvic', 1.7, 1.9, None, (252, 212, 104), (255, 220, 110), [(20.6,-3.1),(20.9,-4.6),(21.6,-6.2),(22.8,-7.6),(24.2,-8.5),(25.7,-8.8),(25.6,-7.0),(25.4,-5.0),(25.3,-3.2)])
elif ARO:                                            # sickle wings: out to the side first, then curving down and back to a point
    wing('pectoral', 2.3, 8.2, (255, 196, 92), (240, 112, 40), [(8.4,-4.5),(9.2,-5.9),(10.8,-7.8),(12.7,-9.3),(15,-10.3),(18.1,-11.3),(16.3,-10.4),(15,-9.6),(14,-8.2),(13.1,-6.8),(12.9,-5.4),(11.5,-4.4),(9.8,-4.0)])
    wing('pelvic', 1.3, 1.3, (252, 176, 74), (240, 104, 38), [(20.3,-6.6),(21.5,-8.6),(23,-10.3),(25.1,-11.5),(24.7,-10),(24.4,-8.6),(23.5,-7.3),(22,-6.3)])
elif BARRA:
    paired('pectoral', at(13.0, -1.6, 4.75), (.42, .10, 1), (.10, 1, -.2), 6.2, 4.8, (148, 138, 98), (206, 200, 170), [(0,.16),(.28,.40),(.62,.50),(.90,.36),(1,.08),(.95,-.20),(.74,-.42),(.40,-.42),(.14,-.24),(0,-.14)])
    traced('pelvic', 1.9, 1.3, .35, (196, 190, 160), (120, 114, 90), [(14.0,-5.8),(15.2,-7.6),(17.2,-9.2),(19.4,-10.1),(20.4,-9.6),(20.2,-8.2),(18.8,-6.8),(16.4,-5.8)])
elif CARP:                                           # broad flat paddles, held out
    traced('pectoral', 3.3, 4.6, None, (140, 102, 60), (190, 128, 66), [(10.1,-5.2),(10.6,-7),(11.6,-9),(13,-10.7),(14.2,-11.9),(15,-11.95),(15.3,-10.5),(15.6,-8.7),(15.2,-7),(14.3,-6.0),(12.2,-5.2)])
    traced('pelvic', 1.9, 2.4, None, (170, 120, 62), (210, 124, 46), [(18.2,-7.4),(19,-10),(20.3,-11.3),(21.5,-12.25),(23,-12.75),(24.1,-12.65),(24.15,-12),(23.6,-10.6),(22.8,-8.8),(22.2,-7.6)])
elif RAIN:                                           # pinkish amber, white at the tips
    paired('pectoral', at(11.1, -3.55, 2.55), (.46, -.16, 1), (.35, 1, 0), 5.6, 2.6, (172, 136, 104), (226, 202, 176), [(0,.14),(.45,.40),(.90,.46),(1,.26),(.90,-.10),(.62,-.46),(.24,-.40),(0,-.16)])
    paired('pelvic', at(21.6, -4.75, 1.2), (.28, -.56, 1), (.5, .8, .6), 5.0, 3.5, (202, 128, 108), (248, 240, 228), [(0,.18),(.50,.46),(.82,.22),(1,-.14),(.95,-.36),(.62,-.44),(.24,-.32),(0,-.16)])
elif TROUT:
    paired('pectoral', at(11.9, -3.3, 2.35), (.44, -.14, 1), (.35, 1, 0), 5.4, 2.5, (150, 118, 62), (198, 168, 104), [(0,.14),(.45,.40),(.96,.46),(1,.30),(.86,-.12),(.62,-.46),(.24,-.40),(0,-.16)])
    paired('pelvic', at(22.4, -4.2, 1.1), (.28, -.52, 1), (.5, .8, .6), 5.6, 4.1, (212, 168, 76), (238, 220, 160), [(0,.16),(.52,.48),(.80,.10),(1,-.30),(.94,-.44),(.60,-.42),(.24,-.30),(0,-.14)])
elif GILL:                                           # long pointed pectorals, clear and yellowish
    paired('pectoral', at(12.6, -2.6, 3.8), (.40, -.10, 1), (.30, 1, 0), 8.6, 4.4, (150, 146, 84), (206, 198, 142), [(0,.16),(.30,.42),(.66,.44),(1,.26),(.86,-.06),(.58,-.36),(.24,-.40),(0,-.18)])
    paired('pelvic', at(14.2, -8.6, 1.2), (.24, -.62, 1), (.5, .8, .5), 6.8, 3.6, (78, 88, 78), (166, 168, 140), [(0,.18),(.45,.44),(1,.30),(.90,-.10),(.60,-.36),(.24,-.32),(0,-.16)])
else:
    fore, hind = ((212, 211, 194), (158, 166, 152)), ((196, 197, 180), (146, 154, 142))
    if SMALL: fore = hind = (FIN_PALE, FIN)
    paired('pectoral', at(15.6, -3.2, 4.72), (.42, .26, 1), (.12, 1, -.2), 6.0, 4.3, *fore)
    paired('pelvic', at(15.2, -7.0, 1.5), (.30, -.80, 1), (.6, .8, .6), 5.0, 3.2, *hind)

# ---------------------------------------------------------------- animation
A = {}
S = lambda amp, hz, ph=0, bias=0: (f'{bias} + ' if bias else '') + f'math.sin(query.anim_time * {round(hz*360, 3)} - {ph}) * {amp}'
SPINE = ['spine1', 'spine2', 'spine3', 'spine4', 'spine5', 'tail', 'tail_tip']
def rot(x=0, y=0, z=0): return {'rotation': [x, y, z]}
def wave(hz, amps, lag, head=0., body=0.):
    a = {'body': rot(y=S(body, hz, 0)), 'head': rot(y=S(head, hz, 150))}
    for i, (b, amp) in enumerate(zip(SPINE, amps)): a[b] = rot(y=S(amp, hz, round(lag*(i + 1), 1)))
    return a
def fins(out, spiny, soft=1, rear=1):
    for k, h in (('dorsal', spiny), ('soft_dorsal', soft), ('anal', rear)):
        for b in FINS[k]: out[b] = {'scale': [1, h, 1]}
def pair(out, name, x=0, y=0, z=0):
    """Left and right together; positive y swings the free edge away from the body."""
    neg = lambda e: f'-({e})' if isinstance(e, str) else -e
    if PEA and name == 'pectoral': y = f'6 + {y}' if isinstance(y, str) else max(y, -4)       # its fins lie along a deep flank: never folded into it
    out[name + '_r'] = rot(x, neg(y), neg(z)); out[name + '_l'] = rot(x, y, z)
LIP_SWING = .80 if DOR else .54                      # the dorado's lip bone hangs straight down in an open mouth
def gape(out, jaw, gill):
    """jaw and gill are (swing, hz, phase, rest) or a fixed angle. The upper lip swings forward with the jaw."""
    e = lambda v, k=1.: S(round(v[0]*k, 2), v[1], v[2], round(v[3]*k, 2)) if isinstance(v, tuple) else round(v*k, 2)
    out['jaw'] = rot(x=e(jaw)); pair(out, 'maxilla', x=e(jaw, -LIP_SWING)); pair(out, 'gill', y=e(gill))
def keys(d, comps): return {f'{t:g}': {'post': v if isinstance(v, list) else comps(v), 'lerp_mode': 'catmullrom'} for t, v in d.items()}
yaw, pitch = (lambda v: [0, v, 0]), (lambda v: [v, 0, 0])

# hovering in place
a = wave(.55, [1.2, 1.8, 2.6, 3.4, 4.2, 7, 9], 42, .8, .6); gape(a, (2.6, .8, 0, 2.6), (2.6, .8, 120, 2.6))
a['root'] = {'rotation': [S(1.4, .23), 0, S(1.2, .31, 40)], 'position': [0, S(.35, .27, 60), 0]}
pair(a, 'pectoral', x=S(10, .95, 70), y=S(24, .95, 0, 16), z=S(12, .95, 40)); pair(a, 'pelvic', y=S(7, .5, 0, 4))
fins(a, .62, S(.04, .55, 90, .94)); A['idle'] = (a, None)
# cruising
a = wave(1.15, [2, 3.2, 4.6, 6, 7, 11, 12], 38, 2.6, 2.2); gape(a, (1.4, .9, 0, 1.4), (1.8, .9, 120, 1.8))
a['root'] = {'rotation': [0, 0, S(1.6, 1.15, 30)], 'position': [S(.35, 1.15, 90), 0, 0]}
pair(a, 'pectoral', y=S(6, .6, 0, -8)); pair(a, 'pelvic', y=-4); fins(a, .45, .85, .92); A['swim'] = (a, None)
# full speed
a = wave(3.3, [3.5, 5.5, 7.5, 9, 10, 15, 16], 36, 4.5, 3.6); gape(a, 2, 1)
a['root'] = {'rotation': [0, 0, S(3, 3.3, 30)], 'position': [S(.6, 3.3, 90), 0, 0]}
pair(a, 'pectoral', y=-20); pair(a, 'pelvic', x=26, y=-9); fins(a, .22, .62, .7); A['burst'] = (a, None)
# turning: the whole spine curls. variable.turn (-1..1) comes from the client entity file
a = {}; T = 'variable.turn'
for b, k in zip(['head', 'body'] + SPINE, [-9, 0, 5, 7, 8, 8, 8, 9, 8]): a[b] = rot(y=f'{T} * {k}')
a['root'] = rot(z=f'{T} * 14')
a['pectoral_r'] = rot(y=f'-8 - {T} * 20'); a['pectoral_l'] = rot(y=f'8 - {T} * 20'); A['turn'] = (a, None)
# stalking a lure: nose down a touch, brakes on, everything flared
a = wave(.85, [1.4, 2, 2.8, 3.6, 4.4, 8, 10], 44, 1.2, .8); gape(a, (3, 1.5, 0, 4), (4, 1.5, 120, 4))
a['root'] = {'rotation': [S(2.5, .4, 0, 5), S(4, .33), 0], 'position': [0, S(.3, .5), S(1.3, .4, 90)]}
pair(a, 'pectoral', x=S(14, 1.9, 70), y=S(24, 1.9, 0, 34), z=S(14, 1.9, 40)); pair(a, 'pelvic', y=S(6, 1, 0, 14)); fins(a, 1); A['stalk'] = (a, None)
# the bite: S-coil, vacuum gape with gills thrown open, clamp, turn away
K = [0, .16, .27, .36, .46, .62, .85, 1.1]
a = {b: {'rotation': keys(dict(zip(K, v)), yaw)} for b, v in {
    'spine1': [0, 8, -4, 2, 6, -4, 2, 0], 'spine2': [0, 12, -7, 3, 9, -6, 3, 0], 'spine3': [0, 8, -12, 2, 12, -9, 4, 0],
    'spine4': [0, -8, -12, 10, 12, -12, 5, 0], 'spine5': [0, -16, -6, 16, 8, -13, 5, 0],
    'tail': [0, -24, 10, 22, -10, -14, 7, 0], 'tail_tip': [0, -22, 24, 14, -20, -8, 7, 0]}.items()}
a['head'] = {'rotation': keys({0:[0,0,0], .16:[3,-7,0], .27:[-13,4,0], .36:[-15,0,0], .46:[4,-5,0], .62:[2,8,0], .85:[0,-3,0], 1.1:[0,0,0]}, yaw)}
gapes = {0:0, .16:4, .25:62, .36:74, .45:6, .54:14, .64:2, 1.1:0}
a['jaw'] = {'rotation': keys(gapes, pitch)}
for s, g in (('_r', -1), ('_l', 1)):
    a['maxilla' + s] = {'rotation': keys({t: round(-v*LIP_SWING, 1) for t, v in gapes.items()}, pitch)}
    a['gill' + s] = {'rotation': keys({0:0, .16:0, .27:9, .38:27, .50:17, .66:4, 1.1:0}, lambda v, g=g: [0, v*g, 0])}
    a['pectoral' + s] = {'rotation': keys({0:0, .14:40, .28:-18, .44:38, .7:20, 1.1:0}, lambda v, g=g: [0, v*g, 0])}
a['root'] = {'rotation': keys({0:[0,0,0], .16:[4,0,0], .3:[-9,0,0], .46:[2,0,10], .7:[3,0,-6], 1.1:[0,0,0]}, yaw)}
fins(a, 1); A['strike'] = (a, 1.1)
# hooked, pulling against the line
a = wave(2.3, [5, 7, 8, 9, 9, 13, 14], 40, 13, 7); gape(a, (7, 2.3, 0, 30), (5, 2.3, 90, 9))
a['head'] = rot(x='-4 + math.sin(query.anim_time * 1490) * 3', y='math.sin(query.anim_time * 828 - 150) * 15 + math.sin(query.anim_time * 2050) * 4', z=S(7, 2.3, 60))
a['root'] = {'rotation': [S(8, .7, 0, 4), S(9, .9), S(14, 1.15, 30)], 'position': [S(1, 1.1), S(.8, .9), 0]}
pair(a, 'pectoral', x=S(12, 2.3), y=S(22, 2.3, 0, 26)); pair(a, 'pelvic', y=12); fins(a, 1); A['fight'] = (a, None)
# airborne head shake
a = wave(3.6, [8, 10, 11, 11, 10, 14, 14], 34, 20, 10); gape(a, (7, 3.6, 0, 66), (7, 3.6, 40, 21))
a['head'] = rot(x=-9, y=S(22, 3.6, 150), z=S(9, 3.6, 90)); a['root'] = rot(z=S(22, 1.8))
pair(a, 'pectoral', y=S(18, 3.6, 0, 38)); pair(a, 'pelvic', y=20); fins(a, 1); A['jump'] = (a, None)
# out of water, on its side: slaps in bursts, then gasps
gate = 'math.clamp(math.sin(query.anim_time * 150) * 3, 0.06, 1)'
def thrash(ks, phs, hz, gate):
    return {b: rot(y=f'math.sin(query.anim_time * {hz} - {ph}) * {k} * {gate}') for b, k, ph in zip(['head'] + SPINE, ks, phs)}
a = thrash([-9, 8, 10, 10, 9, 8, 10, 10], [0, 10, 25, 40, 60, 80, 105, 130], 1150, gate)
a['root'] = {'rotation': [0, 0, f'86 + math.sin(query.anim_time * 1150) * 5 * {gate}'], 'position': [0, f'-3.3 + math.abs(math.sin(query.anim_time * 575)) * 2.2 * {gate}', 0]}
gape(a, (10, .8, 0, 20), (7, .8, 90, 9)); pair(a, 'pectoral', y=6); fins(a, .7, .9, .9); A['flop'] = (a, None)
if TROUT or DOR or MAH or ARO:                       # never still: quicker, tighter strokes, fins folded less
    a = wave(1.35, [1.6, 2.6, 3.8, 5, 6.2, 9, 10], 40, 1.8, 1.5); gape(a, (1.6, 1.2, 0, 1.6), (2, 1.2, 120, 2))
    a['root'] = {'rotation': [S(1.2, .3), 0, S(1.6, 1.35, 30)], 'position': [S(.3, 1.35, 90), 0, 0]}
    pair(a, 'pectoral', y=S(12, .8, 0, 4)); pair(a, 'pelvic', y=S(5, .8, 0, 2)); fins(a, 1, .95, .95); A['idle'] = (a, None)
    a = wave(2.05, [2, 3.2, 4.8, 6.4, 7.6, 11, 12], 40, 2.4, 2); gape(a, (1.4, 1.3, 0, 1.4), (1.8, 1.3, 120, 1.8))
    a['root'] = {'rotation': [0, 0, S(1.8, 2.05, 30)], 'position': [S(.35, 2.05, 90), 0, 0]}
    pair(a, 'pectoral', y=S(5, .9, 0, -6)); pair(a, 'pelvic', y=-3); fins(a, 1, .85, .9); A['swim'] = (a, None)
    # turning without a break in the stroke: a long even curve that grows towards the tail, on top of the swimming; little roll, the inner fin out
    a = {b: rot(y=f'{T} * {k}') for b, k in zip(['head', 'body'] + SPINE, [-7, -1, 2.5, 4, 5.5, 6.5, 7, 7.5, 7])}; a['root'] = rot(z=f'{T} * 7')
    a['pectoral_r'] = rot(y=f'-{T} * 12', z=f'{T} * 6'); a['pectoral_l'] = rot(y=f'-{T} * 12', z=f'{T} * 6'); a['pelvic_r'] = rot(y=f'-{T} * 6'); a['pelvic_l'] = rot(y=f'-{T} * 6'); A['turn'] = (a, None)
    # clearing the water for the fun of it: mouth shut, body flexing one way then the other
    a = wave(2.6, [4, 6, 8, 9, 9, 12, 12], 30, 8, 5); gape(a, 5, 4); a['root'] = rot(z=S(16, .9, 40))
    pair(a, 'pectoral', y=S(10, 2.6, 0, 30)); pair(a, 'pelvic', y=16); fins(a, 1); A['leap'] = (a, None)
    # smaller mouth, smaller gape
    for b in ('jaw', 'maxilla_r', 'maxilla_l'):
        for k in A['strike'][0][b]['rotation'].values(): k['post'] = [round(v*(1. if DOR or BROWN else .74 if ARO else .55 if MAH else .72), 1) for v in k['post']]
if ARO:                                              # never still either, but unhurried: long slow bends that gather toward the tail, wings out, a ripple running down the two long fins
    def glide(hz, amps, head, sink, wing, sway):
        a = wave(hz, amps, 34, head, head*.6); gape(a, (1.2, hz*.7, 0, 1.2), (1.6, hz*.7, 120, 1.8)); fins(a, 1, 1, 1)
        a['root'] = {'rotation': [S(1.0, hz*.31), 0, S(1.8, hz, 30)], 'position': [S(.45, hz, 90), S(sink, hz*.43, 60), 0]}
        for k, sg in (('soft_dorsal', 1), ('anal', -1)):
            for i, b in enumerate(FINS[k]): a[b]['rotation'] = [0, 0, S(sway*sg, hz*1.6, 20)]
        pair(a, 'pectoral', x=S(wing, hz*.5, 40), y=S(wing*.6, hz*.5, 0, 4), z=S(wing*.8, hz*.5, 90)); pair(a, 'pelvic', y=S(5, hz*.6, 30, 3)); return a
    A['idle'] = (glide(.62, [1.6, 2.6, 4.0, 5.6, 7.0, 10, 11], 1.8, .40, 8, 3.5), None); A['swim'] = (glide(.95, [2.0, 3.4, 5.2, 7.2, 8.8, 12, 13], 2.4, .30, 6, 4), None); gape(A['jump'][0], (5, 3.6, 0, 44), (7, 3.6, 40, 21))                 # a steep mouth needs less swing
if CARP:                                             # small soft mouth: sips rather than strikes
    for b in ('jaw', 'maxilla_r', 'maxilla_l'):
        for k in A['strike'][0][b]['rotation'].values(): k['post'] = [round(v*.55, 1) for v in k['post']]
if GILL:                                             # hangs dead still but for the pectorals; small mouth, small gape
    a = wave(.45, [.8, 1.2, 1.8, 2.4, 3, 5, 6.5], 42, .5, .4); gape(a, (2.4, .7, 0, 2.4), (2.6, .7, 120, 2.6))
    a['root'] = {'rotation': [S(1.2, .19), 0, S(1, .27, 40)], 'position': [0, S(.25, .23, 60), 0]}
    pair(a, 'pectoral', x=S(9, 1.2, 70), y=S(26, 1.2, 0, 20), z=S(10, 1.2, 40)); pair(a, 'pelvic', y=S(5, .4, 0, 4)); fins(a, .72, S(.04, .5, 90, .94)); A['idle'] = (a, None)
    for b in ('jaw', 'maxilla_r', 'maxilla_l'):
        for k in A['strike'][0][b]['rotation'].values(): k['post'] = [round(v*.62, 1) for v in k['post']]
GAPE = 30 if CARP else 40 if ARO else 36 if MAH else 38 if GILL else 46                            # how far the thumb pulls the jaw down
# held up by the lower lip: hangs, sways, and every few seconds kicks
gate = 'math.clamp(math.sin(query.anim_time * 97) * 4 - 2.4, 0.05, 1)'
a = thrash([-5, 8, 11, 12, 11, 10, 14, 15], [0, 12, 30, 50, 72, 96, 125, 155], 980, gate)
for b, k, ph in zip(SPINE, [.8, 1, 1.2, 1.4, 1.6, 2.4, 3], [0, 12, 24, 36, 48, 60, 80]):
    a[b]['rotation'][1] += f' + math.sin(query.anim_time * 118 - {ph}) * {k}'
gape(a, (3.5, .7, 0, GAPE), (6, .7, 100, 9))
a['root'] = {'rotation': [S(1.6, .27), S(3, .21, 50), f'math.sin(query.anim_time * 980 - 40) * 4 * {gate}']}
pair(a, 'pectoral', y=S(9, .7, 60, 20)); pair(a, 'pelvic', y=10); fins(a, .8, .95, .95); A['held'] = (a, None)
# held level: lip in the right hand, the root of the tail in the left. The body stays as straight as it is in the water; mouth and gills work, the tail fin waves, now and then a shudder
gate = 'math.clamp(math.sin(query.anim_time * 61) * 6 - 4.9, 0.03, 1)'
a = thrash([-1.5, 1, 1.6, 2, 1.8, 1.4, 7, 9], [0, 12, 30, 50, 72, 96, 125, 155], 860, gate); gape(a, (2.5, .55, 0, GAPE*.8), (6, .55, 90, 9))
for b, k in (('tail', 3), ('tail_tip', 4)): a[b]['rotation'][1] += f' + math.sin(query.anim_time * 74) * {k}'
pair(a, 'pectoral', y=S(6, .5, 60, 14)); pair(a, 'pelvic', y=S(4, .57, 40, 10)); fins(a, .7, .9, .95)
A['cradled'] = (a, None)
if CARP:                                             # rooting: tips nose down on the bed, sucks up mud in quick puffs with the mouth pushed out, then levels off and chews
    END = 9.6; M_AT = at(.6, float(mouth(.6))) - at(20); PITCH = {0:9, .5:24, 1.1:41, 2.0:45, 3.2:42, 4.4:46, 5.0:43, 5.8:27, 6.6:14, 7.6:11, 8.8:10, END:9}; HIGH = {0:5.4, .5:3.2, 1.1:.5, 2.0:.1, 3.2:.6, 4.4:.1, 5.0:.4, 5.8:3.0, 6.6:5.2, 7.6:5.8, 8.8:5.7, END:5.4}
    a = wave(9/END, [1.2, 2.0, 3.0, 4.2, 5.4, 9, 11], 40, .8, .8); place = {}
    for k in PITCH: p = matrix([PITCH[k], 0, 0]) @ M_AT; place[k] = [0, round(HIGH[k] - Y0 - float(p[1]), 2), 0]            # the mouth is what has to meet the ground
    a['root'] = {'rotation': keys(PITCH, pitch), 'position': keys(place, None)}
    sips = [1.25, 1.75, 2.2, 2.9, 3.35, 4.1, 4.55]; J, G, OUT = {0:3}, {0:2}, {0:0}
    for k in sips: J.update({round(k - .13, 2):3, k:27, round(k + .16, 2):6}); OUT.update({round(k - .13, 2):0, k:1, round(k + .16, 2):.15}); G.update({round(k - .05, 2):2, round(k + .16, 2):15, round(k + .36, 2):4})
    for i in range(10): k = 5.9 + i*.30; J.update({round(k, 2):2 + 2*(i % 2 == 0), round(k + .15, 2):10 - (i % 3)*2}); G.update({round(k + .05, 2):3, round(k + .2, 2):8}) if i % 2 == 0 else None
    J[END], G[END], OUT[END] = 3, 2, 0; J, G, OUT = (dict(sorted(d.items())) for d in (J, G, OUT)); push = lambda v: [0, round(-.45*v, 2), round(-.85*v, 2)]
    lin = lambda d: {k: {'post': v['post'], 'lerp_mode': 'linear'} for k, v in d.items()}
    a['jaw'] = {'rotation': lin(keys(J, pitch)), 'position': lin(keys(OUT, push))}
    for s, g in (('_r', -1), ('_l', 1)): a['maxilla' + s] = {'rotation': lin(keys({t: round(-v*LIP_SWING, 1) for t, v in J.items()}, pitch)), 'position': lin(keys(OUT, push))}; a['gill' + s] = {'rotation': lin(keys(G, lambda v, g=g: [0, v*g, 0]))}
    a['head']['rotation'][0] = f'math.clamp(math.sin(query.anim_time * {round(360/END, 3)} + 15) * 5, 0, 2.5)'
    for b in ('barbel1_r', 'barbel1_l', 'barbel2_r', 'barbel2_l'): a[b] = rot(x=S(7, 12/END, 40))
    pair(a, 'pectoral', x=S(12, 12/END, 70), y=S(20, 12/END, 0, 30), z=S(12, 12/END, 40)); pair(a, 'pelvic', y=S(6, 6/END, 0, 14)); fins(a, 1); A['graze'] = (a, END)
    pair(A['swim'][0], 'pectoral', y=S(6, .6, 0, 0))

# ---------------------------------------------------------------- held in the hand
# The hand bone meets the model at y 24. In first person the arm is parked at a fixed
# angle, and the camera looks along +Z of that space; both views below are worked
# back from where the fish should appear.
_h = M.bones['jaw']['pivot']; GRIP = _h + matrix([GAPE, 0, 0]) @ (at(1.0, -1.6 if KIND == 'largemouth_bass' else float(mouth(1.0)) - .45) - _h)      # inside the lower lip
UPRIGHT = facing([.10, 1, .06], [-.97, .1, .24])     # belly toward the hand
LEN = 'variable.length'                              # pixels, nose to tail, as held
def by_length(where, *a):
    """The pose with each offset written as a line through two fish lengths."""
    lo, hi = (hold(*a, where(n)) for n in (10., 20.)); out = {'rotation': lo[0], 'position': [], 'scale': [f'{LEN} / 48'] * 3}
    for p, q in zip(lo[1], hi[1]): out['position'].append(f'{p - (q - p):.2f} + {LEN} * {(q - p) / 10:.3f}')
    return out
LIP = lambda n: [2.6 + n*.11, EYE_Y - .3 + n*.42, -5.6 - n*.49]
FP = by_length(LIP, *FIRST_PERSON, UPRIGHT)
ARM_FP = by_length(LIP, *FIRST_PERSON, facing([-.80, .50, -.33], [.2, 1, .35])); ARM_FP['scale'] = [f'0.24 + {LEN} * 0.022'] * 2 + [f'0.4 + {LEN} * 0.024']     # a smaller hand keeps small fish in sight
TP_ARM = [-78, -14, 0]
PALM = np.array([5., 22, 0]) + matrix(TP_ARM) @ np.array([1., -10.2, -.6])       # end of the raised arm
TP = by_length(lambda n: PALM, TP_ARM, [0, 0, 0], np.eye(3), facing([0, 1, 0], [.5, 0, -.86]))
# the long ones take both hands: the right holds the lip, the left the root of the tail, the fish level across the front. Fish of 45 cm and over.
TWO = not GILL
def two_arms(n):
    """File angles of both arms that put the palms as far apart as lip and tail root of a fish `n` pixels long, and the right palm."""
    lo, hi = -40., 80.
    palm = lambda yaw: np.array([5., 22, 0]) + matrix([ARM_PITCH, yaw, 0]) @ np.array([1., -10.2, -.6])
    for _ in range(40): mid = (lo + hi) / 2; lo, hi = (mid, hi) if palm(mid)[0] < n*.40 else (lo, mid)
    return [ARM_PITCH, round(lo, 1), 0], palm(lo)
ARM_PITCH = -66
if TWO:
    WRIST = float(min(np.arange(33, 39.6, .25), key=lambda t: float(top(t) - bot(t))))                              # where the tail root is thinnest
    drop = lambda y: math.degrees(math.asin(np.clip((at(WRIST)[1] - GRIP[1] - y) / (at(WRIST)[2] - GRIP[2]), -1, 1)))         # tips the fish so that lip and tail root are level
    def level(tilt, turn=0.): t = math.radians(tilt); return facing([math.cos(t), math.sin(t), turn], [-math.sin(t), math.cos(t), -.20 if turn else 0.])
    LIP2 = lambda n: [.3 + n*.42, EYE_Y - 1.7 - n*.10, -4.0 - n*.35]
    CRADLE_FP = by_length(LIP2, *FIRST_PERSON, level(drop(0), .06))
    CRADLE_ARM = by_length(LIP2, *FIRST_PERSON, facing([-.80, .44, -.40], [.3, 1, .35])); CRADLE_ARM['scale'] = ARM_FP['scale']
    # third person: the arms open wider for longer fish, so the pose is a curve through every length rather than a line
    N = np.arange(8, 25.); poses = [hold(two_arms(n)[0], [0, 0, 0], np.eye(3), level(drop(.6 * 48 / 17)), two_arms(n)[1]) for n in N]
    def curve2(ys):
        ys = np.unwrap(np.array(ys), period=360); c = np.polyfit(N, ys, 3); assert np.abs(np.polyval(c, N) - ys).max() < .6, (KIND, ys); return f'{c[3]:.3f} + {LEN} * ({c[2]:.4f} + {LEN} * ({c[1]:.5f} + {LEN} * {c[0]:.6f}))'
    CRADLE_TP = {'rotation': [curve2([p[0][i] for p in poses]) for i in range(3)], 'position': [curve2([p[1][i] for p in poses]) for i in range(3)], 'scale': [f'{LEN} / 48'] * 3}
    HAND = {'scale': [f'(0.35 + {LEN} * 0.018) * 48 / {LEN}'] * 3}; NONE = {'scale': [0, 0, 0]}
ANIMS = {}
for nm, (b, length) in A.items():
    ANIMS[f'animation.{KIND}.{nm}'] = {**({'loop': True} if length is None else {'loop': True, 'animation_length': length} if nm == 'graze' else {'animation_length': length}), 'bones': {('bass_' if nm in ('held', 'cradled') else '') + k: v for k, v in b.items()}}
ANIMS[f'animation.{KIND}.tilt'] = {'loop': True, 'bones': {'root': rot('variable.pitch')}}
ANIMS[f'animation.{KIND}.hold_first_person'] = {'loop': True, 'bones': {'grip': FP, 'bass_glove': ARM_FP, **({'bass_cradle': NONE} if TWO else {})}}
ANIMS[f'animation.{KIND}.hold_third_person'] = {'loop': True, 'bones': {'grip': TP, 'bass_glove': {'scale': [0, 0, 0]}, **({'bass_cradle': NONE} if TWO else {})}}
if TWO:
    ANIMS[f'animation.{KIND}.cradle_first_person'] = {'loop': True, 'bones': {'grip': CRADLE_FP, 'bass_glove': CRADLE_ARM, 'bass_cradle': HAND}}
    ANIMS[f'animation.{KIND}.cradle_third_person'] = {'loop': True, 'bones': {'grip': CRADLE_TP, 'bass_glove': NONE, 'bass_cradle': NONE}}
if KIND == 'largemouth_bass': ANIMS['animation.largemouth_bass.player_lift'] = {'loop': True, 'bones': {
    'rightarm': rot(*[f'variable.is_first_person ? 0 : {v}' for v in (TP_ARM[0] + 18, TP_ARM[1], 0)])}}

if KIND == 'largemouth_bass':                        # both arms held still, whatever the walk would do with them; one pose for each length of fish, in pixels
    for n in range(8, 25):
        (px, yaw, _), _p = two_arms(n); ANIMS[f'animation.largemouth_bass.player_cradle_{n}'] = {'loop': True, 'bones': {b: rot(*[f'variable.is_first_person ? 0 : {v} - this' for v in (px, yaw*k, 0)]) for b, k in (('rightarm', 1), ('leftarm', -1))}}

glove(M, GRIP)
if TWO:
    cradle(M, 'cradle', at(WRIST, float(bot(WRIST)) + .5), float(wid(WRIST))*.72/1.75, .30, next(b for b in reversed(['body'] + SPINE) if M.bones[b]['pivot'][2] <= Z0 + WRIST))

if __name__ == '__main__':
    img, used = M.atlas.pack()
    held = held_geometry(M, f'geometry.{KIND}_held', GRIP)
    write_geo(f'models/entity/{KIND}.geo.json', M.geometry(f'geometry.{KIND}', skip=('glove', 'cradle')), held)
    if not SMALL: write_json(f'animations/{KIND}.animation.json', {'format_version': '1.8.0', 'animations': ANIMS})     # both bass move alike and share bones
    write_png(f'textures/entity/{KIND}.png', img)
    print(KIND, 'pieces', M.pieces(), 'bones', len(M.bones), 'texture rows', used, '/', M.tex[1], '| FP', FP['rotation'], FP['position'])
