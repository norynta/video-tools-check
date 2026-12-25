#import <Foundation/Foundation.h>
NS_ASSUME_NONNULL_BEGIN
// One model on the phone's own engine. Inputs and outputs: { "name", "type" (float32 or int64), "dims" [numbers], "data" NSData }
@interface PhoneModel : NSObject
- (nullable instancetype)initWithPath:(NSString *)path error:(NSError **)error;
- (nullable NSArray<NSDictionary *> *)run:(NSArray<NSDictionary *> *)inputs error:(NSError **)error;
@end
NS_ASSUME_NONNULL_END
