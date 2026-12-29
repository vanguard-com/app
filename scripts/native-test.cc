#include <dlfcn.h>
#include <stdio.h>
#include <string.h>
#include <time.h>
#include <vector>
#include "tflite/c/c_api.h"
#if __has_include("tflite/delegates/xnnpack/xnnpack_delegate.h")
#include "tflite/delegates/xnnpack/xnnpack_delegate.h"
#define HAS_X 1
#endif
static double now() { timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec + t.tv_nsec / 1e9; }
static void report(void*, const char* f, va_list a) { char b[300]; vsnprintf(b, 300, f, a); printf("   says: %s\n", b); }
int main(int c, char** v) {
  const char* arch =
#ifdef __aarch64__
      "arm64";
#else
      "x86_64";
#endif
  for (int k = 2; k < c; k++)
    for (int threads : {-1, 4})
      for (int x = 0; x < 2; x++) {
        TfLiteModel* m = TfLiteModelCreateFromFile(v[k]);
        TfLiteInterpreterOptions* o = TfLiteInterpreterOptionsCreate();
        TfLiteInterpreterOptionsSetErrorReporter(o, report, nullptr);
        if (threads > 0) TfLiteInterpreterOptionsSetNumThreads(o, threads);
        TfLiteDelegate* d = nullptr;
        if (x) {
#ifdef HAS_X
          auto q = (decltype(&TfLiteXNNPackDelegateOptionsDefault))dlsym(RTLD_DEFAULT, "TfLiteXNNPackDelegateOptionsDefault");
          auto w = (decltype(&TfLiteXNNPackDelegateCreate))dlsym(RTLD_DEFAULT, "TfLiteXNNPackDelegateCreate");
          if (!q || !w) { printf("RESULT no xnnpack symbol\n"); continue; }
          auto p = q(); p.num_threads = 4; d = w(&p);
          TfLiteInterpreterOptionsAddDelegate(o, d);
#else
          printf("RESULT no xnnpack header\n"); continue;
#endif
        }
        TfLiteInterpreter* i = TfLiteInterpreterCreate(m, o);
        int a = i ? TfLiteInterpreterAllocateTensors(i) : -1, r = -1;
        float out[6] = {0}; double s = now();
        if (a == 0) {
          TfLiteTensor* t = TfLiteInterpreterGetInputTensor(i, 0);
          size_t n = TfLiteTensorByteSize(t);
          std::vector<char> in(n, 127);
          if (TfLiteTensorType(t) == kTfLiteFloat32) for (size_t j = 0; j < n / 4; j++) ((float*)in.data())[j] = .5f;
          TfLiteTensorCopyFromBuffer(t, in.data(), n);
          s = now(); r = TfLiteInterpreterInvoke(i);
          if (r == 0) memcpy(out, TfLiteTensorData(TfLiteInterpreterGetOutputTensor(i, 0)), 24);
        }
        const char* name = strrchr(v[k], '/') + 1;
        printf("RESULT %s %s %s threads=%d xnnpack=%d allocate=%d invoke=%d %.2fs %.4f %.4f %.4f %.4f\n", v[1], arch, name, threads, x, a, r, now() - s, out[0], out[1], out[2], out[3]);
        fflush(stdout);
        if (i) TfLiteInterpreterDelete(i);
      }
}
