import Foundation
import UPicCLICore

@main
struct UPicCLIMain {
    static func main() async {
        let output = await UPicCLIApp.run(arguments: Array(CommandLine.arguments.dropFirst()))
        if !output.stdout.isEmpty {
            FileHandle.standardOutput.write(Data(output.stdout.utf8))
        }
        if !output.stderr.isEmpty {
            FileHandle.standardError.write(Data(output.stderr.utf8))
        }
        exit(output.exitCode)
    }
}
