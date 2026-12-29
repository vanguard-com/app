"""Makes a converted model safe for phones: python fix-model-shapes.py in.tflite out.tflite

It changes how the file is written, not its weights:
- TensorFlow Lite gives RESHAPE the memory of its input, and SOFTMAX then writes there, even when a later step still needs
  the input. Its C library has no XNNPACK switched on to avoid this, so D-FINE returned weaker scores. A copy goes first.
- onnx2tf marks sizes as unknown although the input size never changes, so memory is planned again while the model runs.
  The real sizes are written instead.
- ai-edge-quantizer stores weights after the main part of the file. The Android library does not find them there and stops
  with "Input tensor lacks data". They move into the main part.
- Steps that give the same answer for every picture become stored values.
Needs ai-edge-litert and flatbuffers.
"""
import sys

import flatbuffers
import numpy as np
from ai_edge_litert import schema_py_generated as schema
from ai_edge_litert.interpreter import Interpreter, OpResolverType

source, out = sys.argv[1:3]
run = Interpreter(source, num_threads=4, experimental_preserve_all_tensors=True,
                  experimental_op_resolver_type=OpResolverType.BUILTIN_WITHOUT_DEFAULT_DELEGATES)
run.allocate_tensors()
for item in run.get_input_details():
    run.set_tensor(item['index'], np.full(item['shape'], 0.5, item['dtype']))
run.invoke()
sizes = {t['index']: t['shape'].tolist() for t in run.get_tensor_details()}

raw = open(source, 'rb').read()
model = schema.ModelT.InitFromPackedBuf(raw, 0)
assert len(model.subgraphs) == 1
moved = 0
for buffer in model.buffers:
    if buffer.offset > 1:
        buffer.data = np.frombuffer(raw, np.uint8, buffer.size, buffer.offset)
        buffer.offset = buffer.size = 0
        moved += 1
graph = model.subgraphs[0]
fixed = {i for i, t in enumerate(graph.tensors) if model.buffers[t.buffer].data is not None and len(model.buffers[t.buffer].data)}
kept = []
for step in graph.operators:
    code = model.operatorCodes[step.opcodeIndex]
    kind = max(code.builtinCode, code.deprecatedBuiltinCode)
    inputs = [i for i in step.inputs if i >= 0]
    # The size of a tensor is known here, so asking for it is a fixed answer too.
    if (kind == schema.BuiltinOperator.SHAPE or all(i in fixed for i in inputs)) and kind != schema.BuiltinOperator.DEQUANTIZE:
        for index in step.outputs:
            value = np.ascontiguousarray(run.get_tensor(index))
            stored = schema.BufferT()
            stored.data = np.frombuffer(value.tobytes(), np.uint8)
            model.buffers.append(stored)
            graph.tensors[index].buffer = len(model.buffers) - 1
            graph.tensors[index].shape = np.array(value.shape, np.int32)
            fixed.add(index)
    else:
        kept.append(step)
print('steps', len(graph.operators), 'kept', len(kept), 'weights moved', moved)

changed = 0
for index, tensor in enumerate(model.subgraphs[0].tensors):
    if tensor.shapeSignature is not None and -1 in list(tensor.shapeSignature):
        tensor.shape = np.array(sizes[index], np.int32)
        changed += 1
    tensor.shapeSignature = None
# Give a RESHAPE its own copy when another step also reads its input.
readers = {}
for step in kept:
    for index in set(int(i) for i in step.inputs if i >= 0):
        readers[index] = readers.get(index, 0) + 1
add = next(i for i, c in enumerate(model.operatorCodes)
           if max(c.builtinCode, c.deprecatedBuiltinCode) == schema.BuiltinOperator.ADD)
zero = None
graph.operators = []
copies = 0
for step in kept:
    code = model.operatorCodes[step.opcodeIndex]
    index = int(step.inputs[0])
    if (max(code.builtinCode, code.deprecatedBuiltinCode) == schema.BuiltinOperator.RESHAPE and readers[index] > 1
            and graph.tensors[index].type == schema.TensorType.FLOAT32):
        if zero is None:
            stored = schema.BufferT()
            stored.data = np.zeros(4, np.uint8)
            model.buffers.append(stored)
            tensor = schema.TensorT()
            tensor.name, tensor.type, tensor.shape, tensor.buffer = b'zero', schema.TensorType.FLOAT32, np.array([1], np.int32), len(model.buffers) - 1
            graph.tensors.append(tensor)
            zero = len(graph.tensors) - 1
        tensor = schema.TensorT()
        tensor.name, tensor.type, tensor.shape, tensor.buffer = b'copy', schema.TensorType.FLOAT32, graph.tensors[index].shape, 0
        graph.tensors.append(tensor)
        copy = schema.OperatorT()
        copy.opcodeIndex = add
        copy.inputs, copy.outputs = np.array([index, zero], np.int32), np.array([len(graph.tensors) - 1], np.int32)
        copy.builtinOptionsType, copy.builtinOptions = schema.BuiltinOptions.AddOptions, schema.AddOptionsT()
        graph.operators.append(copy)
        step.inputs = np.array([len(graph.tensors) - 1, *step.inputs[1:]], np.int32)
        copies += 1
    graph.operators.append(step)
print('copies', copies)
builder = flatbuffers.Builder(1 << 20)
builder.Finish(model.Pack(builder), b'TFL3')
open(out, 'wb').write(builder.Output())
print(out, 'sizes written:', changed)
