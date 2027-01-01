# Macht aus dem Tiefenmodell Depth Anything V2 Small (Apache 2.0) die kleine Fassung models/tiefe.onnx (27 statt 99 MB).
# Vorher: pip install onnx onnxruntime onnxslim und die Ausgangsdatei als dyn.onnx ablegen:
# https://github.com/fabio-sim/Depth-Anything-ONNX/releases/download/v2.0.0/depth_anything_v2_vits_dynamic.onnx
import onnx,onnxslim,os,numpy as np
from onnx import numpy_helper as nh,helper as h,TensorProto as T
from onnxruntime.quantization import quantize_dynamic,QuantType
onnxslim.slim('dyn.onnx','fd.onnx')
quantize_dynamic('fd.onnx','qd.onnx',op_types_to_quantize=['MatMul'],weight_type=QuantType.QInt8,per_channel=True,extra_options={'MatMulConstBOnly':True})
m=onnx.load('qd.onnx');g=m.graph;I={i.name:i for i in g.initializer};new=[]
for n in g.node:
    if n.op_type in('Conv','ConvTranspose') and n.input[1] in I:
        t=I[n.input[1]];w=nh.to_array(t)
        if w.dtype!=np.float32 or w.size<4000: continue
        ax=0 if n.op_type=='Conv' else 1;r=tuple(i for i in range(w.ndim) if i!=ax);s=np.maximum(np.abs(w).max(axis=r),1e-9)/127;sh=[1]*w.ndim;sh[ax]=-1
        q=np.clip(np.round(w/s.reshape(sh)),-127,127).astype(np.int8);b=t.name
        g.initializer.remove(t);g.initializer.extend([nh.from_array(q,b+'_q'),nh.from_array(s.astype(np.float32),b+'_s')]);new.append(h.make_node('DequantizeLinear',[b+'_q',b+'_s'],[b],axis=ax))
for n in reversed(new): g.node.insert(0,n)
onnx.save(m,'tiefe.onnx');print(os.path.getsize('tiefe.onnx')/1e6,len(new))
