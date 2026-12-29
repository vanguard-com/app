import numpy as np
from PIL import Image
from skimage import data

im = Image.fromarray(data.astronaut()).convert("RGB").resize((640, 640))
(np.asarray(im, "f") / 255)[None].tofile("photo.bin")
