# Deploying the app

The live app runs on one EC2 server: HydraDB in Docker, the API and the Next.js site as systemd services, and Caddy for HTTPS.

## 1. Create the server (AWS CLI, us-east-2)

```
aws ec2 create-key-pair --key-name rule-trace --query KeyMaterial --output text > ~/.ssh/rule-trace.pem
aws ec2 create-security-group --group-name rule-trace --description "ADGM SelfGraph web"
# SSH from your own IP only; HTTP and HTTPS from anywhere
aws ec2 authorize-security-group-ingress --group-name rule-trace --protocol tcp --port 22  --cidr <your-ip>/32
aws ec2 authorize-security-group-ingress --group-name rule-trace --protocol tcp --port 80  --cidr 0.0.0.0/0
aws ec2 authorize-security-group-ingress --group-name rule-trace --protocol tcp --port 443 --cidr 0.0.0.0/0
aws ec2 run-instances --instance-type m7i-flex.large --key-name rule-trace --security-groups rule-trace \
  --image-id $(aws ssm get-parameter --name /aws/service/canonical/ubuntu/server/24.04/stable/current/amd64/hvm/ebs-gp3/ami-id --query Parameter.Value --output text) \
  --block-device-mappings 'DeviceName=/dev/sda1,Ebs={VolumeSize=30,VolumeType=gp3}'
```

m7i-flex.large (2 vCPU, 8 GB) leaves room for the embedding model. The API needs 2-3 GB.

## 2. Copy the code, data and graph

The data, the search index and the HydraDB store are not in git. Copy them from a machine that has run `make data citations graph`:

```
ssh ubuntu@SERVER 'git clone https://github.com/Anikhet/rule-trace.git'
tar czf - data .hydradb .env | ssh ubuntu@SERVER 'cd rule-trace && tar xzf -'
```

## 3. Install and start

```
ssh ubuntu@SERVER 'cd rule-trace && HOST=<server-ip>.nip.io bash deploy/setup-server.sh'
```

The site is then served at `https://<server-ip>.nip.io`. To remove everything, terminate the instance and delete the security group and key pair.
