#import "OrtBridge.h"
#include <onnxruntime/onnxruntime_cxx_api.h>
#include <memory>
#include <string>
#include <vector>
static Ort::Env &theEnv() { static Ort::Env env(ORT_LOGGING_LEVEL_WARNING, "phone"); return env; }
static void fill(NSError **error, const char *what) { if (error) *error = [NSError errorWithDomain:@"PhoneModel" code:1 userInfo:@{NSLocalizedDescriptionKey : [NSString stringWithUTF8String:what] ?: @"The model failed."}]; }
@implementation PhoneModel { std::unique_ptr<Ort::Session> _session; std::vector<std::string> _outs; }
- (nullable instancetype)initWithPath:(NSString *)path error:(NSError **)error {
  if (!(self = [super init])) return nil;
  try {
    Ort::SessionOptions o; o.SetIntraOpNumThreads((int)MAX(1, MIN(4, NSProcessInfo.processInfo.activeProcessorCount - 1))); o.SetGraphOptimizationLevel(ORT_ENABLE_ALL);
    _session = std::make_unique<Ort::Session>(theEnv(), path.UTF8String, o); Ort::AllocatorWithDefaultOptions a;
    for (size_t i = 0; i < _session->GetOutputCount(); i++) _outs.emplace_back(_session->GetOutputNameAllocated(i, a).get());
  } catch (const std::exception &e) { fill(error, e.what()); return nil; }
  return self;
}
- (nullable NSArray<NSDictionary *> *)run:(NSArray<NSDictionary *> *)inputs error:(NSError **)error {
  try {
    auto mem = Ort::MemoryInfo::CreateCpu(OrtArenaAllocator, OrtMemTypeDefault); std::vector<std::string> names; std::vector<Ort::Value> vals; std::vector<NSData *> hold;
    for (NSDictionary *x in inputs) {
      std::vector<int64_t> dims; size_t count = 1; for (NSNumber *n in x[@"dims"]) { dims.push_back(n.longLongValue); count *= n.unsignedLongValue; }
      NSData *d = x[@"data"]; hold.push_back(d); BOOL whole = [x[@"type"] isEqualToString:@"int64"]; if (d.length != count * (whole ? 8 : 4)) throw std::runtime_error("The input size is wrong.");
      names.emplace_back([x[@"name"] UTF8String]);
      if (whole) vals.push_back(Ort::Value::CreateTensor<int64_t>(mem, (int64_t *)d.bytes, count, dims.data(), dims.size())); else vals.push_back(Ort::Value::CreateTensor<float>(mem, (float *)d.bytes, count, dims.data(), dims.size()));
    }
    std::vector<const char *> in, out; for (auto &s : names) in.push_back(s.c_str()); for (auto &s : _outs) out.push_back(s.c_str());
    auto got = _session->Run(Ort::RunOptions{nullptr}, in.data(), vals.data(), vals.size(), out.data(), out.size()); NSMutableArray *list = [NSMutableArray array];
    for (size_t i = 0; i < got.size(); i++) { auto info = got[i].GetTensorTypeAndShapeInfo(); if (info.GetElementType() != ONNX_TENSOR_ELEMENT_DATA_TYPE_FLOAT) continue; NSMutableArray *dims = [NSMutableArray array]; for (auto n : info.GetShape()) [dims addObject:@(n)]; [list addObject:@{ @"name" : [NSString stringWithUTF8String:_outs[i].c_str()], @"dims" : dims, @"data" : [NSData dataWithBytes:got[i].GetTensorData<float>() length:info.GetElementCount() * 4] }]; }
    return list;
  } catch (const std::exception &e) { fill(error, e.what()); return nil; }
}
@end
