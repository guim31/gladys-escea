# Security policy

## Reporting a vulnerability

Please do **not** report a security problem in a public issue, pull request or
forum post.

Report it privately through GitHub instead: open the **Security** tab of this
repository, then **Report a vulnerability**.

No such button? Private reporting is not enabled yet: open an issue that only
asks the maintainers for a private contact, without any detail of the problem,
and send the report there.

Include, when you can:

- the version of the integration and of Gladys;
- what an attacker can do, and the steps to reproduce it;
- the log lines that help (remove tokens, passwords and addresses first).

The fix ships as a new version of the integration, and the advisory is
published once users can update.

## Supported versions

Only the latest release receives security fixes: update the integration from
Gladys before reporting a problem.

## Scope

In scope: the code of this repository and the Docker image it publishes.

What the integration holds: the addresses of the fireplaces, stored by Gladys
in the integration configuration, and their serial numbers, kept in the
devices. Nothing is written to `/data`. The PIN the fireplace sends with its
serial number is never read, stored nor logged.

Network: the container only talks to Gladys and, in UDP on port 3300, to the
addresses of the fireplaces (it listens on that port inside the container; no
port is published on the host). The search of the Discover tab asks the Gladys
core to broadcast one fixed request on UDP port 3300, declared in the manifest
and shown on the install screen. The Escea protocol has no authentication nor
encryption: anyone on the local network can read and command the fireplaces,
which is why commands from Gladys are off until "Allow commands" is ticked.

Out of scope: Gladys Assistant itself (see its
[security policy](https://github.com/GladysAssistant/Gladys/security/policy)),
the fireplace and its network module, and the Escea app.
