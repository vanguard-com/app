"""Rebuild a D-FINE model in assets/models from an official checkpoint.

l and s name the 80 COCO types. rooms is the small model with 365 types, for furniture.

Needs a checkout of https://github.com/Peterande/D-FINE, the checkpoint named in
the matching assets/models JSON file, torch, onnx, onnx2tf 2.6.9, ai-edge-quantizer,
ai-edge-litert and flatbuffers.
Usage: python convert-object-model.py l|s|rooms D-FINE-checkout checkpoint.pth output-folder

Only convolutions are stored as 8-bit. Fully connected layers must stay float: an 8-bit version of
those loads in TensorFlow Lite 2.17, which iPhones use, but returns wrong objects.
"""
import pathlib
import subprocess
import sys

import torch

size, repo, checkpoint, out = sys.argv[1:5]
assert size in ('l', 's', 'rooms')
config = 's_obj365' if size == 'rooms' else f'{size}_obj2coco'
sys.path.insert(0, repo)
from src.core import YAMLConfig  # noqa: E402

cfg = YAMLConfig(f'{repo}/configs/dfine/objects365/dfine_hgnetv2_{config}.yml')
cfg.yaml_cfg['HGNetv2']['pretrained'] = False
cfg.yaml_cfg['eval_spatial_size'] = [640, 640]
saved = torch.load(checkpoint, map_location='cpu', weights_only=True)
state = saved['ema']['module'] if 'ema' in saved else saved['model']
generated = {'decoder.anchors', 'decoder.valid_mask'}
result = cfg.model.load_state_dict(
    {k: v for k, v in state.items() if k not in generated}, strict=False)
assert set(result.missing_keys) == generated and not result.unexpected_keys


class Detector(torch.nn.Module):
    """One row per box: ymin, xmin, ymax, xmax, class, score."""

    def __init__(self):
        super().__init__()
        self.model = cfg.model.deploy()

    def forward(self, images):
        output = self.model(images)
        score, label = torch.sigmoid(output['pred_logits']).max(-1, keepdim=True)
        x, y, w, h = output['pred_boxes'].split(1, -1)
        return torch.cat([y - h / 2, x - w / 2, y + h / 2, x + w / 2, label.float(), score], -1)


folder = pathlib.Path(out)
folder.mkdir(parents=True, exist_ok=True)
onnx = folder / f'dfine-{size}.onnx'
torch.onnx.export(Detector().eval(), (torch.rand(1, 3, 640, 640),), str(onnx),
                  input_names=['images'], output_names=['detections'], opset_version=16,
                  do_constant_folding=True, dynamo=False)
subprocess.run(['onnx2tf', '-i', str(onnx), '-o', str(folder), '-osd', '-n'], check=True)

from ai_edge_quantizer import quantizer, recipe  # noqa: E402

rules = recipe.dynamic_wi8_afp32()
for rule in rules:
    rule['operation'] = 'CONV_2D'
quantizer.Quantizer(str(folder / f'dfine-{size}_float32.tflite'), rules).quantize().export_model(
    str(folder / f'dfine-{size}.tflite'), overwrite=True)

# Without this the file does not run on Android and gives weaker scores where XNNPACK is off.
made = folder / f'dfine-{size}.tflite'
subprocess.run([sys.executable, str(pathlib.Path(__file__).with_name('fix-model-shapes.py')), str(made), str(made)], check=True)
