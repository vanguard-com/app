import sys, time, numpy as np
from ai_edge_litert.interpreter import Interpreter, OpResolverType as O

x = np.fromfile("photo.bin", "f").reshape(1, 640, 640, 3)
for n in ("s", "rooms", "l"):
    for kind in ("", "-android"):
        for fast in (0, 1):
            i = Interpreter(f"assets/models/dfine-{n}{kind}.tflite", num_threads=4, experimental_op_resolver_type=O.AUTO if fast else O.BUILTIN_WITHOUT_DEFAULT_DELEGATES)
            i.allocate_tensors(); i.set_tensor(i.get_input_details()[0]["index"], x); i.invoke()
            t = time.time(); [i.invoke() for _ in range(3)]
            o = i.get_tensor(i.get_output_details()[0]["index"])[0]
            print("RESULT arm", n + kind, "fast" if fast else "plain", round((time.time() - t) / 3, 3), "s", [f"{int(r[4])}:{r[5]:.2f}" for r in o if r[5] > 0.45], flush=True)
