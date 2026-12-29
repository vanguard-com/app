import platform, time
import ai_edge_litert, numpy as np
from ai_edge_litert.interpreter import Interpreter, OpResolverType as O

print(platform.machine(), getattr(ai_edge_litert, "__version__", "?"))
for n in ["dfine-s", "dfine-rooms", "dfine-l", "face-looks"]:
    for r in (O.AUTO, O.BUILTIN_WITHOUT_DEFAULT_DELEGATES):
        for threads in (1, 4):
            try:
                i = Interpreter(f"assets/models/{n}.tflite", experimental_op_resolver_type=r, num_threads=threads)
                i.allocate_tensors()
                d = i.get_input_details()[0]
                i.set_tensor(d["index"], np.full(d["shape"], 0.5, "f"))
                s = time.time()
                i.invoke()
                o = i.get_tensor(i.get_output_details()[0]["index"])
                print("RESULT", n, r, threads, "ok", round(time.time() - s, 2), o.ravel()[:6], flush=True)
            except Exception as e:
                print("RESULT", n, r, threads, "FAIL", str(e)[:300], flush=True)
